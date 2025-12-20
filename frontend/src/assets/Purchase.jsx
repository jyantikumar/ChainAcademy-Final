import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { ethers } from 'ethers';
import contractData from '../utils/BookNFT.json';

export default function Purchase({ account }) {
  const [booksForSale, setBooksForSale] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isBuying, setIsBuying] = useState(null);

  const CONTRACT_ADDRESS = "0x59DF9a73735664f110D4eC3b8c7B47B94FBF1227";
  const contractABI = contractData.abi;
  
  const SEPOLIA_CHAIN_ID_HEX = '0xaa36a7';
  const SEPOLIA_CHAIN_ID_DEC = 11155111n;

  // Fetch all books for sale
  const fetchBooksForSale = async () => {
    try {
      if (!window.ethereum) throw new Error("No crypto wallet found.");
      
      const provider = new ethers.BrowserProvider(window.ethereum);
      const contract = new ethers.Contract(CONTRACT_ADDRESS, contractABI, provider);

      // Get the total number of tokens minted
      const nextTokenId = await contract.nextTokenId();
      const totalTokens = Number(nextTokenId);

      const books = [];
      
      for (let tokenId = 0; tokenId < totalTokens; tokenId++) {
        try {
          const [isForSale, price, owner, tokenURI] = await Promise.all([
            contract.isForSale(tokenId),
            contract.bookPrices(tokenId),
            contract.ownerOf(tokenId).catch(() => null),
            contract.tokenURI(tokenId).catch(() => null)
          ]);

          if (isForSale && price > 0 && owner) {
            // Fetch metadata from IPFS
            let metadata = null;
            if (tokenURI) {
              try {
                const ipfsUrl = tokenURI.replace('ipfs://', 'https://ipfs.io/ipfs/');
                const response = await fetch(ipfsUrl);
                metadata = await response.json();
              } catch (err) {
                console.warn(`Could not fetch metadata for token ${tokenId}:`, err);
              }
            }

            const isOwner = account && owner.toLowerCase() === account.toLowerCase();
            
            books.push({
              tokenId,
              price: ethers.formatEther(price),
              priceWei: price,
              owner,
              tokenURI,
              metadata,
              isOwner: isOwner
            });
            
            console.log(`[FETCH] Token ${tokenId}: Owner=${owner.slice(0,6)}..., CurrentAccount=${account?.slice(0,6)}..., isOwner=${isOwner}`);
          }
        } catch (err) {
          continue;
        }
      }

      setBooksForSale(books);
      console.log(`[FETCH] Total: ${books.length} books. Current account: ${account}`);
    } catch (err) {
      console.error("Error fetching books for sale:", err);
      toast.error(`Error: ${err.reason || err.message}`);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (account) {
      console.log(`[ACCOUNT CHANGE] Purchase component: Account changed to ${account}`);
      fetchBooksForSale();
    }
  }, [account]);

  // Set up event listeners
  useEffect(() => {
    if (!window.ethereum || !account) return;

    const setupEventListeners = async () => {
      try {
        const provider = new ethers.BrowserProvider(window.ethereum);
        const contract = new ethers.Contract(CONTRACT_ADDRESS, contractABI, provider);

        contract.on('BookListed', (tokenId) => {
          console.log('BookListed event:', tokenId);
          toast.success(`New book listed for sale!`);
          fetchBooksForSale();
        });

        contract.on('BookSold', (tokenId, buyer, seller, price) => {
          console.log('BookSold event:', { tokenId, buyer, seller, price });
          toast.success(`Book sold!`);
          fetchBooksForSale();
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

  const handleBuyBook = async (tokenId, priceWei, ownerAddress) => {
    if (!account) {
      toast.error("Please connect your wallet first!");
      return;
    }

    console.log(`[BUY ATTEMPT] Token ${tokenId}: Owner=${ownerAddress}, CurrentAccount=${account}`);

    setIsBuying(tokenId);
    const notification = toast.loading("Processing purchase...");

    try {
      if (!window.ethereum) throw new Error("No crypto wallet found.");
      
      let provider = new ethers.BrowserProvider(window.ethereum);
      const network = await provider.getNetwork();

      // Switch to Sepolia if needed
      if (network.chainId !== SEPOLIA_CHAIN_ID_DEC) {
        toast.loading("Switching to Sepolia...", { id: notification });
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

      toast.loading("Confirming purchase...", { id: notification });
      
      const signer = await provider.getSigner();
      const currentBuyer = await signer.getAddress();
      console.log(`[BUYER INFO] Buyer address: ${currentBuyer}, Seller address: ${ownerAddress}`);
      
      const contract = new ethers.Contract(CONTRACT_ADDRESS, contractABI, signer);

      // Send transaction with value
      console.log(`[TRANSACTION] Sending ${ethers.formatEther(priceWei)} ETH for token ${tokenId}`);
      const tx = await contract.buyBook(tokenId, {
        value: priceWei
      });
      
      toast.loading("Processing transaction on Sepolia...", { id: notification });
      console.log(`[TX SENT] Transaction hash: ${tx.hash}`);
      
      const receipt = await tx.wait();
      console.log(`[TX CONFIRMED] Receipt:`, receipt);

      toast.success("Book purchased successfully!", { id: notification });
      
      fetchBooksForSale();
      
    } catch (err) {
      console.error("[BUY ERROR]:", err);
      const errorMessage = err.reason || err.message || "An unexpected error occurred";
      toast.error(`Error: ${errorMessage}`, { id: notification });
    } finally {
      setIsBuying(null);
    }
  };

  const handleRefresh = () => {
    setIsLoading(true);
    fetchBooksForSale();
    toast.success("Refreshing book listings...");
  };

  return (
    <div className="max-w-6xl mx-auto p-4">
      <div className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-3xl font-bold text-white">Book Marketplace</h1>
          <p className="text-slate-400 mt-2">
            Browse and purchase digital books as NFTs
            {account && (
              <span className="ml-2 text-sm text-slate-500">
                (Connected: {account.slice(0, 6)}...{account.slice(-4)})
              </span>
            )}
          </p>
        </div>
        <button
          onClick={handleRefresh}
          disabled={isLoading}
          className="bg-slate-800 hover:bg-slate-700 text-white px-4 py-2 rounded-lg flex items-center gap-2 transition-colors disabled:opacity-50"
        >
          <svg 
            className={`w-5 h-5 ${isLoading ? 'animate-spin' : ''}`} 
            fill="none" 
            stroke="currentColor" 
            viewBox="0 0 24 24"
          >
            <path 
              strokeLinecap="round" 
              strokeLinejoin="round" 
              strokeWidth={2} 
              d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" 
            />
          </svg>
          {isLoading ? 'Loading...' : 'Refresh'}
        </button>
      </div>

      {!account ? (
        <div className="text-center py-12 bg-slate-900 rounded-2xl border border-slate-800">
          <div className="text-slate-400 mb-4">
            <svg className="w-16 h-16 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
          </div>
          <h3 className="text-xl font-semibold text-white mb-2">Connect Your Wallet</h3>
          <p className="text-slate-400">Please connect your wallet to browse and purchase books.</p>
        </div>
      ) : isLoading ? (
        <div className="text-center py-12">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto"></div>
          <p className="text-slate-400 mt-4">Loading books for sale...</p>
        </div>
      ) : booksForSale.length === 0 ? (
        <div className="text-center py-12 bg-slate-900 rounded-2xl border border-slate-800">
          <div className="text-slate-400 mb-4">
            <svg className="w-16 h-16 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.746 0 3.332.477 4.5 1.253v13C19.832 18.477 18.246 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
            </svg>
          </div>
          <h3 className="text-xl font-semibold text-white mb-2">No Books Available</h3>
          <p className="text-slate-400">There are currently no books listed for sale.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {booksForSale.map((book) => {
            // REMOVED: No restriction - anyone can buy any book
            const canBuy = true;
            console.log(`[RENDER] Book ${book.tokenId}: isOwner=${book.isOwner}, canBuy=${canBuy}, Owner=${book.owner.slice(0,6)}..., Account=${account?.slice(0,6)}...`);
            
            return (
              <div 
                key={book.tokenId} 
                className="bg-slate-900 rounded-2xl border border-slate-800 overflow-hidden hover:border-slate-600 transition-all duration-300"
              >
                {/* Book Cover */}
                <div className="h-48 bg-gradient-to-br from-blue-900/30 to-purple-900/30 flex items-center justify-center relative overflow-hidden">
                  {book.metadata?.image ? (
                    <img 
                      src={book.metadata.image.replace('ipfs://', 'https://ipfs.io/ipfs/')} 
                      alt={book.metadata.name || `Book #${book.tokenId}`}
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
                  {book.isOwner && (
                    <div className="absolute top-3 left-3">
                      <span className="bg-blue-600 text-white text-xs px-2 py-1 rounded-full">
                        Your Book
                      </span>
                    </div>
                  )}
                </div>

                {/* Book Details */}
                <div className="p-5">
                  <div className="flex justify-between items-start mb-3">
                    <h3 className="text-lg font-bold text-white truncate">
                      {book.metadata?.name || `Book #${book.tokenId}`}
                    </h3>
                    <span className="bg-slate-800 text-blue-400 text-sm font-semibold px-3 py-1 rounded-full">
                      {book.price} ETH
                    </span>
                  </div>

                  {book.metadata?.description && (
                    <p className="text-slate-400 text-sm mb-4 line-clamp-2">
                      {book.metadata.description}
                    </p>
                  )}

                  <div className="space-y-2 mb-4">
                    {book.metadata?.attributes?.map((attr, index) => (
                      <div key={index} className="flex justify-between">
                        <span className="text-slate-500 text-xs">{attr.trait_type}:</span>
                        <span className="text-slate-300 text-xs font-medium">{attr.value}</span>
                      </div>
                    ))}
                  </div>

                  <div className="flex justify-between items-center text-sm text-slate-500 mb-4">
                    <div>
                      <span className="block">Token ID: {book.tokenId}</span>
                  
                    </div>
                   
                  </div>

                  {/* Buy Button - NOW SHOWS FOR ALL BOOKS INCLUDING OWNER'S */}
                  {canBuy && (
                    <button
                      onClick={() => handleBuyBook(book.tokenId, book.priceWei, book.owner)}
                      disabled={isBuying === book.tokenId}
                      className={`w-full py-3 rounded-xl font-bold text-white transition-all flex items-center justify-center gap-2
                        ${isBuying === book.tokenId
                          ? 'bg-slate-700 cursor-not-allowed'
                          : book.isOwner
                            ? 'bg-blue-600 hover:bg-blue-800'
                            : 'bg-blue-600 hover:bg-blue-800'
                        }`}
                    >
                      {isBuying === book.tokenId ? (
                        <>
                          <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                          Processing...
                        </>
                      ) : book.isOwner ? (
                        <>
                         <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
                          </svg>
                          Buy Now
                        </>
                      ) : (
                        <>
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
                          </svg>
                          Buy Now
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
      
    </div>
  );
}