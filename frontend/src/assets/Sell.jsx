import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { ethers } from 'ethers';
import contractData from '../utils/BookNFT.json';

export default function Sell({ account }) {
  const [tokenId, setTokenId] = useState('');
  const [price, setPrice] = useState('');
  const [isListing, setIsListing] = useState(false);
  const [isApproving, setIsApproving] = useState(false);
  const [nftDetails, setNftDetails] = useState(null);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [needsApproval, setNeedsApproval] = useState(false);
  const [approvalConfirmed, setApprovalConfirmed] = useState(false);

  const CONTRACT_ADDRESS = "0x59DF9a73735664f110D4eC3b8c7B47B94FBF1227";
  const contractABI = contractData.abi;
  
  const SEPOLIA_CHAIN_ID_HEX = '0xaa36a7';
  const SEPOLIA_CHAIN_ID_DEC = 11155111n;

  useEffect(() => {
    if (!tokenId.trim() || !account) {
      setNftDetails(null);
      setNeedsApproval(false);
      setApprovalConfirmed(false);
      return;
    }
    
    const fetchNFTDetails = async () => {
      setIsLoadingDetails(true);
      try {
        if (!window.ethereum) throw new Error("No crypto wallet found.");
        
        const provider = new ethers.BrowserProvider(window.ethereum);
        const contract = new ethers.Contract(CONTRACT_ADDRESS, contractABI, provider);
        
        const tokenIdNum = parseInt(tokenId);
        if (isNaN(tokenIdNum) || tokenIdNum < 0) {
          throw new Error("Invalid token ID");
        }
        
        const [owner, isForSale, bookPrice, needsApprovalCheck] = await Promise.all([
          contract.ownerOf(tokenIdNum),
          contract.isForSale(tokenIdNum),
          contract.bookPrices(tokenIdNum),
          contract.needsApproval(tokenIdNum).catch(() => true) // Default to true if function doesn't exist
        ]);

        const isOwner = owner.toLowerCase() === account.toLowerCase();
        
        // Check approval status
        let approvalNeeded = needsApprovalCheck;
        if (!needsApprovalCheck) {
          // Double-check approval status
          const approvedAddress = await contract.getApproved(tokenIdNum);
          const isApprovedForAll = await contract.isApprovedForAll(account, CONTRACT_ADDRESS);
          approvalNeeded = approvedAddress !== CONTRACT_ADDRESS && !isApprovedForAll;
        }

        setNftDetails({
          exists: true,
          isOwner,
          isForSale,
          currentPrice: ethers.formatEther(bookPrice),
          tokenId: tokenIdNum
        });
        
        setNeedsApproval(approvalNeeded && isOwner);
        // Reset approval confirmed when checking a new token or if approval is needed
        if (approvalNeeded && isOwner) {
          setApprovalConfirmed(false);
        }
        
      } catch (err) {
        console.error("Error fetching NFT:", err);
        setNftDetails({ exists: false });
        setNeedsApproval(false);
      } finally {
        setIsLoadingDetails(false);
      }
    };

    const timeoutId = setTimeout(fetchNFTDetails, 500);
    return () => clearTimeout(timeoutId);
  }, [tokenId, account]);

  const handleApprove = async () => {
    if (!account || !nftDetails?.isOwner) return;
    
    setIsApproving(true);
    const notification = toast.loading("Approving contract...");
    
    try {
      const provider = new ethers.BrowserProvider(window.ethereum);
      const signer = await provider.getSigner();
      const contract = new ethers.Contract(CONTRACT_ADDRESS, contractABI, signer);

      // Try single token approval first
      const tx = await contract.approve(CONTRACT_ADDRESS, nftDetails.tokenId, {
        gasLimit: 100000
      });
      
      toast.loading("Waiting for confirmation...", { id: notification });
      await tx.wait();
      
      // Update state
      setNeedsApproval(false);
      setApprovalConfirmed(true);
      
    } catch (err) {
      console.error("Approval Error:", err);
      const errorMsg = err.reason || err.message || "Failed to approve contract";
      toast.error(`Error: ${errorMsg}`, { id: notification });
    } finally {
      setIsApproving(false);
    }
  };

  const handleListForSale = async (e) => {
    e.preventDefault();
    if (!account) return toast.error("Connect wallet first!");
    if (!nftDetails?.isOwner) return toast.error("You don't own this NFT!");
    if (!price || parseFloat(price) <= 0) return toast.error("Please enter a valid price!");
    
    const priceInWei = ethers.parseEther(price);
    
    // If approval is needed, handle it first
    if (needsApproval && !approvalConfirmed) {
      setIsApproving(true);
      const approvalNotification = toast.loading("Approving contract...");
      
      try {
        if (!window.ethereum) throw new Error("No crypto wallet found.");
        
        const provider = new ethers.BrowserProvider(window.ethereum);
        const signer = await provider.getSigner();
        const contract = new ethers.Contract(CONTRACT_ADDRESS, contractABI, signer);

        const tx = await contract.approve(CONTRACT_ADDRESS, nftDetails.tokenId, {
          gasLimit: 100000
        });
        
        await tx.wait();
        
        setNeedsApproval(false);
        setApprovalConfirmed(true);
        
        await new Promise(resolve => setTimeout(resolve, 1000));
        
      } catch (err) {
        console.error("Approval Error:", err);
        const errorMsg = err.reason || err.message || "Failed to approve contract";
        toast.error(`Approval Error: ${errorMsg}`, { id: approvalNotification });
        setIsApproving(false);
        return;
      } finally {
        setIsApproving(false);
      }
    }
    
    // Now proceed with listing
    setIsListing(true);
    const notification = toast.loading("Listing NFT for sale...");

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

      toast.loading("Confirming listing...", { id: notification });
      
      const signer = await provider.getSigner();
      const contract = new ethers.Contract(CONTRACT_ADDRESS, contractABI, signer);

      const tx = await contract.listBookForSale(nftDetails.tokenId, priceInWei, {
        gasLimit: 300000
      });
      
      console.log('Transaction sent:', tx.hash);
      toast.loading("Processing transaction...", { id: notification });
      
      const receipt = await tx.wait();
      console.log('Transaction confirmed:', receipt);

      toast.success("NFT listed for sale successfully!", { id: notification });
      
      // Update local state
      setNftDetails({
        ...nftDetails,
        isForSale: true,
        currentPrice: price
      });
      
      // Clear price field and reset approval state
      setPrice('');
      setApprovalConfirmed(false);
      
    } catch (err) {
      console.error("Listing Error:", err);
      const errorMessage = err.reason || err.message || "An unexpected error occurred";
      toast.error(`Error: ${errorMessage}`, { id: notification });
    } finally {
      setIsListing(false);
    }
  };

  const handleCancelListing = async () => {
    const notification = toast.loading("Cancelling listing...");
    
    try {
      const provider = new ethers.BrowserProvider(window.ethereum);
      const signer = await provider.getSigner();
      const contract = new ethers.Contract(CONTRACT_ADDRESS, contractABI, signer);

      const tx = await contract.cancelListing(nftDetails.tokenId, {
        gasLimit: 200000
      });
      
      await tx.wait();
      toast.success("Listing cancelled successfully!", { id: notification });
      
      // Update local state
      setNftDetails({
        ...nftDetails,
        isForSale: false,
        currentPrice: '0'
      });
      
    } catch (err) {
      console.error("Cancel Error:", err);
      const errorMsg = err.reason || err.message || "Failed to cancel listing";
      toast.error(`Error: ${errorMsg}`, { id: notification });
    }
  };

  return (
    <div className="max-w-xl mx-auto bg-slate-900 p-8 rounded-2xl border border-slate-800">
      <h2 className="text-2xl font-bold text-white mb-6">List NFT for Sale</h2>
      
      <div className="space-y-6">
        <div>
          <label className="block text-slate-300 mb-2">Token ID</label>
          <input 
            type="number"
            placeholder="Enter NFT token ID"
            value={tokenId}
            onChange={(e) => setTokenId(e.target.value)}
            className="w-full bg-slate-800 border border-slate-700 p-3 rounded-lg text-white outline-none"
            min="0"
            step="1"
          />
          
          {tokenId && (
            <div className="mt-4 p-4 bg-slate-800 rounded-lg border border-slate-700">
              {isLoadingDetails ? (
                <div className="flex items-center gap-2">
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-500"></div>
                  <p className="text-slate-400">Verifying NFT details...</p>
                </div>
              ) : nftDetails?.exists ? (
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <span className={`font-medium ${nftDetails.isOwner ? 'text-green-400' : 'text-red-400'}`}>
                      {nftDetails.isOwner ? 'Book exists in library ' : 'Book does not exist in library'}
                    </span>
                  </div>
                  
             
              
                  {nftDetails.isForSale && (
                    <div className="flex justify-between items-center">
                      <span className="text-slate-300">Current Price:</span>
                      <span className="text-slate-300 font-medium">{nftDetails.currentPrice} ETH</span>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-red-400">Book not found or invalid token ID</p>
              )}
            </div>
          )}
        </div>

        {/* Action Section */}
        {nftDetails?.isOwner && (
          <form onSubmit={handleListForSale} className="space-y-4 pt-4 border-t border-slate-800">
            {nftDetails.isForSale ? (
              <div className="space-y-4">
                <div className="p-3 bg-yellow-600/10 border border-yellow-600/30 rounded-lg">
                  <p className="text-yellow-400 text-sm">
                    This NFT is currently listed for {nftDetails.currentPrice} ETH
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCancelListing}
                  className="w-full py-3 bg-red-600 hover:bg-red-500 text-white rounded-lg transition-colors font-semibold"
                >
                  Cancel Listing
                </button>
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-slate-300 mb-2">Sale Price (ETH)</label>
                  <input 
                    type="number"
                    placeholder="0.01"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    required
                    step="0.001"
                    min="0.001"
                    disabled={isListing || isApproving}
                    className={`w-full bg-slate-800 border border-slate-700 p-3 rounded-lg text-white outline-none ${
                      isListing || isApproving ? 'opacity-50 cursor-not-allowed' : ''
                    }`}
                  />
                  <p className="text-slate-400 text-xs mt-1">Minimum: 0.001 ETH</p>
                </div>
                
                <button
                  type="submit"
                  disabled={isListing || isApproving || !price || parseFloat(price) <= 0}
                  className={`w-full py-3 rounded-lg font-semibold text-white transition-all 
                    ${isListing || isApproving || !price || parseFloat(price) <= 0
                      ? 'bg-slate-700 cursor-not-allowed opacity-50'
                      : needsApproval && !approvalConfirmed
                        ? 'bg-yellow-600 hover:bg-yellow-500'
                        : 'bg-green-600 hover:bg-green-500'
                    }`}
                >
                  {isApproving ? (
                    <div className="flex items-center justify-center gap-2">
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                      Approving Contract...
                    </div>
                  ) : isListing ? (
                    <div className="flex items-center justify-center gap-2">
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                      Listing NFT...
                    </div>
                  ) : needsApproval && !approvalConfirmed ? (
                    'List for Sale'
                  ) : (
                    'List for Sale'
                  )}
                </button>
                
                {needsApproval && !approvalConfirmed && price && parseFloat(price) > 0 && (
                  <p className="text-yellow-400 text-xs text-center">
                    Clicking will first approve the contract, then list your NFT
                  </p>
                )}
              </>
            )}
          </form>
        )}
      </div>
    </div>
  );
}