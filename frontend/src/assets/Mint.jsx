import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { ethers } from 'ethers';
import contractData from '../utils/BookNFT.json';

export default function Mint({ account }) {
  const [metadataURI, setMetadataURI] = useState('');
  const [isMinting, setIsMinting] = useState(false);

  const CONTRACT_ADDRESS = "0x59DF9a73735664f110D4eC3b8c7B47B94FBF1227";
  const contractABI = contractData.abi;
  
  const SEPOLIA_CHAIN_ID_HEX = '0xaa36a7';
  const SEPOLIA_CHAIN_ID_DEC = 11155111n;

  const handleMint = async (e) => {
    e.preventDefault();
    if (!account) return toast.error("Connect wallet first!");
    if (!metadataURI.trim()) return toast.error("Enter metadata URI!");
    
    setIsMinting(true);
    const notification = toast.loading("Minting NFT...");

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

      toast.loading("", { id: notification });
      
      const signer = await provider.getSigner();
      const contract = new ethers.Contract(CONTRACT_ADDRESS, contractABI, signer);

      console.log('Minting with metadata URI:', metadataURI);
      const tx = await contract.mintBook(metadataURI, {
        gasLimit: 300000
      });
      
      toast.loading("Processing transaction...", { id: notification });
      console.log('Transaction sent:', tx.hash);
      
      const receipt = await tx.wait();
      console.log('Transaction confirmed:', receipt);

      // Get token ID from event
      const tokenId = receipt.logs[0].topics[1];
      const decodedTokenId = parseInt(tokenId, 16);
      
      toast.success(`NFT minted successfully! Token ID: ${decodedTokenId}`, { id: notification });
      
      // Clear form
      setMetadataURI('');
      
    } catch (err) {
      console.error("Minting Error:", err);
      const errorMessage = err.reason || err.message || "An unexpected error occurred";
      toast.error(`Error: ${errorMessage}`, { id: notification });
    } finally {
      setIsMinting(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto bg-slate-900 p-8 rounded-2xl border border-slate-800">
      <h2 className="text-2xl font-bold text-white mb-6">Mint Your Book NFT</h2>
      
      <div className="space-y-6">
        <div>
          <label className="block text-slate-300 mb-2">
            Metadata URI (IPFS or HTTPS)
            <span className="text-slate-500 text-sm ml-2">
              e.g., ipfs://Qm... or https://...
            </span>
          </label>
          <input 
            type="text"
            placeholder="ipfs://Qm..."
            value={metadataURI}
            onChange={(e) => setMetadataURI(e.target.value)}
            className="w-full bg-slate-800 border border-slate-700 p-3 rounded-lg text-white outline-none"
          />
          <p className="text-slate-400 text-xs mt-1">
            Upload your book metadata to IPFS first (cover image, title, description, attributes)
          </p>
        </div>

        {!account ? (
          <div className="p-4 bg-yellow-600/10 border border-yellow-600/30 rounded-lg">
            <p className="text-yellow-400">Please connect your wallet to mint</p>
          </div>
        ) : (
          <button
            onClick={handleMint}
            disabled={isMinting || !metadataURI.trim()}
            className={`w-full py-3 rounded-lg font-semibold text-white transition-all 
              ${isMinting || !metadataURI.trim()
                ? 'bg-slate-700 cursor-not-allowed opacity-50'
                : 'bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500'
              }`}
          >
            {isMinting ? (
              <div className="flex items-center justify-center gap-2">
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                Minting...
              </div>
            ) : (
              'Mint Book NFT'
            )}
          </button>
        )}
      </div>
    </div>
  );
}