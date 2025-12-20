import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { ethers } from 'ethers';
import contractData from '../utils/BookNFT.json';

export default function MyLibrary({ account }) {
  const [myNFTs, setMyNFTs] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedPDF, setSelectedPDF] = useState(null); // New state for PDF viewing

  const CONTRACT_ADDRESS = "0x59DF9a73735664f110D4eC3b8c7B47B94FBF1227";
  const contractABI = contractData.abi;
  
  const SEPOLIA_CHAIN_ID_HEX = '0xaa36a7';
  const SEPOLIA_CHAIN_ID_DEC = 11155111n;

  // Fetch all NFTs owned by the user
  const fetchMyNFTs = async () => {
    if (!account) {
      setMyNFTs([]);
      setIsLoading(false);
      return;
    }

    try {
      setIsLoading(true);
      if (!window.ethereum) throw new Error("No crypto wallet found.");
      
      const provider = new ethers.BrowserProvider(window.ethereum);
      const contract = new ethers.Contract(CONTRACT_ADDRESS, contractABI, provider);

      // Get the total number of tokens minted
      const nextTokenId = await contract.nextTokenId();
      const totalTokens = Number(nextTokenId);

      // Check each token to see if it's owned by the user
      const ownedNFTs = [];
      
      // Use Promise.all for better performance
      const promises = [];
      
      for (let tokenId = 0; tokenId < totalTokens; tokenId++) {
        promises.push(checkTokenOwnership(tokenId, contract));
      }
      
      const results = await Promise.allSettled(promises);
      
      for (const result of results) {
        if (result.status === 'fulfilled' && result.value) {
          ownedNFTs.push(result.value);
        }
      }

      // Sort by tokenId (newest first)
      ownedNFTs.sort((a, b) => b.tokenId - a.tokenId);
      setMyNFTs(ownedNFTs);
      
      console.log(`[MY LIBRARY] Found ${ownedNFTs.length} NFTs for account: ${account}`);
      
    } catch (err) {
      console.error("Error fetching NFTs:", err);
      toast.error(`Error: ${err.reason || err.message}`);
    } finally {
      setIsLoading(false);
    }
  };

  // Helper function to check token ownership
  const checkTokenOwnership = async (tokenId, contract) => {
    try {
      const owner = await contract.ownerOf(tokenId);
      
      if (owner.toLowerCase() === account.toLowerCase()) {
        // Get sale status and other details
        const [isForSale, price, tokenURI] = await Promise.all([
          contract.isForSale(tokenId).catch(() => false),
          contract.bookPrices(tokenId).catch(() => 0),
          contract.tokenURI(tokenId).catch(() => null)
        ]);

        // Fetch metadata from IPFS
        let metadata = null;
        if (tokenURI) {
          try {
            // Try multiple IPFS gateways
            const ipfsHash = tokenURI.replace('ipfs://', '');
            const gateways = [
              `https://ipfs.io/ipfs/${ipfsHash}`,
              `https://gateway.pinata.cloud/ipfs/${ipfsHash}`,
              `https://cloudflare-ipfs.com/ipfs/${ipfsHash}`
            ];
            
            for (const gateway of gateways) {
              try {
                const response = await fetch(gateway, { timeout: 3000 });
                if (response.ok) {
                  metadata = await response.json();
                  break;
                }
              } catch (e) {
                continue; // Try next gateway
              }
            }
          } catch (err) {
            console.warn(`Could not fetch metadata for token ${tokenId}:`, err);
          }
        }

        return {
          tokenId,
          isForSale,
          price: price > 0 ? ethers.formatEther(price) : '0',
          priceWei: price,
          tokenURI,
          metadata,
          owner
        };
      }
    } catch (err) {
      // Token might not exist, skip it
      return null;
    }
    return null;
  };

  // Function to open PDF
  const openPDF = (nft) => {
    // Check if metadata has a PDF file
    if (nft.metadata?.pdf || nft.metadata?.file) {
      // Extract PDF URL from metadata
      const pdfUrl = nft.metadata.pdf || nft.metadata.file;
      const ipfsUrl = pdfUrl.replace('ipfs://', 'https://ipfs.io/ipfs/');
      setSelectedPDF({
        url: ipfsUrl,
        title: nft.metadata?.name || `Book #${nft.tokenId}`
      });
    } else if (nft.metadata?.image) {
      // If no PDF but has image, show a message
      toast.error("This book doesn't have a PDF file available.");
    } else {
      toast.error("No content available for this book.");
    }
  };

  // Function to close PDF viewer
  const closePDF = () => {
    setSelectedPDF(null);
  };

  useEffect(() => {
    if (account) {
      fetchMyNFTs();
      
      // Set up polling for updates (optional)
      const interval = setInterval(fetchMyNFTs, 30000);
      return () => clearInterval(interval);
    } else {
      setMyNFTs([]);
      setIsLoading(false);
    }
  }, [account]);

  // Set up event listeners for real-time updates
  useEffect(() => {
    if (!window.ethereum || !account) return;

    const setupEventListeners = async () => {
      try {
        const provider = new ethers.BrowserProvider(window.ethereum);
        const contract = new ethers.Contract(CONTRACT_ADDRESS, contractABI, provider);

        // Listen for ownership changes
        contract.on('BookMinted', (tokenId, author) => {
          console.log('BookMinted event:', tokenId, author);
          const isMyBook = author.toLowerCase() === account.toLowerCase();
          if (isMyBook) {
            fetchMyNFTs();
            toast.success("New book added to your library!");
          }
        });

        contract.on('BookSold', (tokenId, buyer, seller) => {
          console.log('BookSold event:', tokenId, buyer, seller);
          const isMyBook = seller.toLowerCase() === account.toLowerCase() || 
                          buyer.toLowerCase() === account.toLowerCase();
          if (isMyBook) {
            fetchMyNFTs();
            toast.success("Library updated!");
          }
        });

        contract.on('BookListed', (tokenId) => {
          console.log('BookListed event:', tokenId);
          // Just update the list
          fetchMyNFTs();
        });

        return () => {
          contract.removeAllListeners();
        };
      } catch (err) {
        console.error("Error setting up event listeners:", err);
      }
    };

    setupEventListeners();
  }, [account]);

  const handleListForSale = async (tokenId, price) => {
    if (!account || !price) {
      toast.error("Please enter a price!");
      return;
    }

    const notification = toast.loading("Listing book for sale...");
    try {
      if (!window.ethereum) throw new Error("No crypto wallet found.");
      
      let provider = new ethers.BrowserProvider(window.ethereum);
      const network = await provider.getNetwork();

      // Switch to Sepolia if needed
      if (network.chainId !== SEPOLIA_CHAIN_ID_DEC) {
        toast.loading("", { id: notification });
        try {
          await window.ethereum.request({
            method: 'wallet_switchEthereumChain',
            params: [{ chainId: SEPOLIA_CHAIN_ID_HEX }],
          });
          
          await new Promise(resolve => setTimeout(resolve, 1000));
          provider = new ethers.BrowserProvider(window.ethereum);
        } catch (switchError) {
          if (switchError.code === 4902) {
            throw new Error("Sepolia network not found in wallet. Please add it.");
          }
          throw new Error("Network switch rejected.");
        }
      }

      toast.loading("Confirming transaction...", { id: notification });
      
      const signer = await provider.getSigner();
      const contract = new ethers.Contract(CONTRACT_ADDRESS, contractABI, signer);

      const priceInWei = ethers.parseEther(price);
      const tx = await contract.listBookForSale(tokenId, priceInWei);
      
      toast.loading("Processing transaction...", { id: notification });
      await tx.wait();

      toast.success("Book listed for sale successfully!", { id: notification });
      
      // Update local state
      setMyNFTs(prev => prev.map(nft => 
        nft.tokenId === tokenId 
          ? { ...nft, isForSale: true, price, priceWei: priceInWei }
          : nft
      ));
      
    } catch (err) {
      console.error("Listing Error:", err);
      const errorMessage = err.reason || err.message || "An unexpected error occurred";
      toast.error(`Error: ${errorMessage}`, { id: notification });
    }
  };

  const handleCancelListing = async (tokenId) => {
    const notification = toast.loading("Cancelling listing...");
    try {
      const provider = new ethers.BrowserProvider(window.ethereum);
      const signer = await provider.getSigner();
      const contract = new ethers.Contract(CONTRACT_ADDRESS, contractABI, signer);

      const tx = await contract.cancelListing(tokenId);
      await tx.wait();

      toast.success("Listing cancelled successfully!", { id: notification });
      
      // Update local state
      setMyNFTs(prev => prev.map(nft => 
        nft.tokenId === tokenId 
          ? { ...nft, isForSale: false, price: '0', priceWei: 0 }
          : nft
      ));
      
    } catch (err) {
      console.error("Cancel Error:", err);
      toast.error(`Error: ${err.reason || err.message}`, { id: notification });
    }
  };

  const formatAddress = (addr) => {
    if (!addr) return '';
    return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
  };

  return (
    <div className="max-w-7xl mx-auto p-4">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white">My Library</h1>
        {account && (
          <p className="text-slate-400 mt-2">
            Books owned by: {formatAddress(account)}
            <span className="ml-2 text-sm text-slate-500">
              ({myNFTs.length} {myNFTs.length === 1 ? 'book' : 'books'})
            </span>
          </p>
        )}
      </div>

      {/* Books Grid */}
      {!account ? (
        <div className="text-center py-12 bg-slate-900 rounded-2xl border border-slate-800">
          <div className="text-slate-400 mb-4">
            <svg className="w-16 h-16 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
          </div>
          <h3 className="text-xl font-semibold text-white mb-2">Connect Your Wallet</h3>
          <p className="text-slate-400">Connect your wallet to view your library.</p>
        </div>
      ) : isLoading ? (
        <div className="text-center py-12">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto"></div>
          <p className="text-slate-400 mt-4">Loading your library...</p>
        </div>
      ) : myNFTs.length === 0 ? (
        <div className="text-center py-12 bg-slate-900 rounded-2xl border border-slate-800">
          <div className="text-slate-400 mb-4">
            <svg className="w-16 h-16 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.746 0 3.332.477 4.5 1.253v13C19.832 18.477 18.246 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
            </svg>
          </div>
          <h3 className="text-xl font-semibold text-white mb-2">Your Library is Empty</h3>
          <p className="text-slate-400">You don't own any books yet. Mint your first book!</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {myNFTs.map((nft) => (
            <div 
              key={nft.tokenId} 
              className={`bg-slate-900 rounded-2xl border overflow-hidden transition-all duration-300 hover:border-slate-600
                ${nft.isForSale ? 'border-yellow-600/50' : 'border-slate-800'}`}
            >
              
              {/* Book Cover */}
              <div className="h-48 bg-gradient-to-br from-blue-900/30 to-purple-900/30 flex items-center justify-center relative overflow-hidden">
                {nft.metadata?.image ? (
                  <img 
                    src={nft.metadata.image.replace('ipfs://', 'https://ipfs.io/ipfs/')} 
                    alt={nft.metadata.name || `Book #${nft.tokenId}`}
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      e.target.style.display = 'none';
                    }}
                  />
                ) : (
                  <div className="text-center">
                    <svg className="w-16 h-16 text-slate-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.746 0 3.332.477 4.5 1.253v13C19.832 18.477 18.246 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                    </svg>
                  </div>
                )}
                
                {/* Status Badge */}
                {nft.isForSale && (
                  <div className="absolute top-3 right-3">
                    <span className="bg-yellow-600 text-white text-xs px-2 py-1 rounded-full">
                      For Sale
                    </span>
                  </div>
                )}
              </div>

              {/* Book Details */}
              <div className="p-5">
                <div className="flex justify-between items-start mb-3">
                  <h3 className="text-lg font-bold text-white truncate">
                    {nft.metadata?.name || `Book #${nft.tokenId}`}
                  </h3>
                  {nft.isForSale && (
                    <span className="bg-yellow-600/20 text-yellow-400 text-sm font-semibold px-3 py-1 rounded-full whitespace-nowrap">
                      {nft.price} ETH
                    </span>
                  )}
                </div>

                {nft.metadata?.description && (
                  <p className="text-slate-400 text-sm mb-4 line-clamp-2">
                    {nft.metadata.description}
                  </p>
                )}

                <div className="space-y-2 mb-4">
                  {nft.metadata?.attributes?.slice(0, 3).map((attr, index) => (
                    <div key={index} className="flex justify-between">
                      <span className="text-slate-500 text-xs">{attr.trait_type}:</span>
                      <span className="text-slate-300 text-xs font-medium">{attr.value}</span>
                    </div>
                  ))}
                </div>

                <div className="flex flex-col gap-2 text-sm text-slate-500 mb-4">
                  <div className="flex justify-between">
                    <span>Token ID:</span>
                    <span className="text-slate-300 font-mono">#{nft.tokenId}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Status:</span>
                    <span className={nft.isForSale ? 'text-yellow-400' : 'text-green-400'}>
                      {nft.isForSale ? 'For Sale' : 'In Library'}
                    </span>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="space-y-2">
                  <div className="flex gap-2">
                    {/* Read/View Button */}
                    <button
                      onClick={() => openPDF(nft)}
                      className="flex-1 bg-blue-600 hover:bg-blue-500 text-white py-2 rounded-lg transition-colors w-full font-medium flex items-center justify-center gap-2"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.746 0 3.332.477 4.5 1.253v13C19.832 18.477 18.246 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                      </svg>
                      Read
                    </button>
                  
                    
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* PDF Viewer Modal */}
      {selectedPDF && (
        <div className="fixed inset-0 bg-black bg-opacity-75 z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 rounded-2xl w-full max-w-6xl h-[90vh] flex flex-col">
            {/* Modal Header */}
            <div className="flex justify-between items-center p-4 border-b border-slate-800">
              <h3 className="text-xl font-bold text-white">{selectedPDF.title}</h3>
              <button
                onClick={closePDF}
                className="text-slate-400 hover:text-white p-2 rounded-full hover:bg-slate-800 transition-colors"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            
            {/* PDF Viewer */}
            <div className="flex-1 overflow-hidden">
              <iframe
                src={`https://docs.google.com/gview?url=${encodeURIComponent(selectedPDF.url)}&embedded=true`}
                title={selectedPDF.title}
                className="w-full h-full border-0"
                sandbox="allow-same-origin allow-scripts allow-popups allow-forms"
              />
            </div>
            
            
          </div>
        </div>
      )}

    
    </div>
  );
}