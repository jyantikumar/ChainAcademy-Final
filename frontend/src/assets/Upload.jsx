import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { ethers } from 'ethers';
import { uploadFileToIPFS, uploadJSONToIPFS } from '../services/pinata';
import contractData from '../utils/BookNFT.json'; 

export default function Upload({ account }) {
  const [formData, setFormData] = useState({
    title: '',
    author: '',
    isbn: '',
    price: '',
    genre: ''
  });
  const [coverImage, setCoverImage] = useState(null);
  const [pdfFile, setPdfFile] = useState(null);
  const [isUploading, setIsUploading] = useState(false);

  const CONTRACT_ADDRESS = "0x59DF9a73735664f110D4eC3b8c7B47B94FBF1227";
  const SEPOLIA_CHAIN_ID_HEX = '0xaa36a7'; // Required for network switching

  const handleInputChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleMint = async (e) => {
    e.preventDefault();
    if (!account) return toast.error("Please connect your wallet");
    if (!coverImage || !pdfFile) return toast.error("Please select both files");

    const loadingToast = toast.loading("Uploading to IPFS...");
    setIsUploading(true);

    try {
      let provider = new ethers.BrowserProvider(window.ethereum);
      const network = await provider.getNetwork();
      
      if (network.chainId !== 11155111n) {
        toast.loading("Switching to Sepolia...", { id: loadingToast });
        try {
          await window.ethereum.request({
            method: 'wallet_switchEthereumChain',
            params: [{ chainId: SEPOLIA_CHAIN_ID_HEX }],
          });
          await new Promise(resolve => setTimeout(resolve, 1000));
          provider = new ethers.BrowserProvider(window.ethereum);
        } catch (switchError) {
          throw new Error("Please switch your wallet to the Sepolia network.");
        }
      }

      const imageHash = await uploadFileToIPFS(coverImage);
      const pdfHash = await uploadFileToIPFS(pdfFile);

      const metadata = {
        name: formData.title,
        author: formData.author,
        image: `ipfs://${imageHash}`,
        pdf: `ipfs://${pdfHash}`,
        attributes: [
          { trait_type: "ISBN", value: formData.isbn },
          { trait_type: "Genre", value: formData.genre }
        ]
      };

      const metadataHash = await uploadJSONToIPFS(metadata);
      const metadataURI = `ipfs://${metadataHash}`;

      // Validate metadata URI
      if (!metadataURI || !metadataURI.startsWith('ipfs://')) {
        throw new Error("Invalid metadata URI generated");
      }

      console.log('Metadata URI:', metadataURI);
      console.log('Metadata hash:', metadataHash);

      toast.loading("Awaiting MetaMask approval...", { id: loadingToast });
      const signer = await provider.getSigner(); 
      const contract = new ethers.Contract(
        CONTRACT_ADDRESS, 
        contractData.abi, 
        signer
      );

      const code = await provider.getCode(CONTRACT_ADDRESS);
      if (code === '0x' || code === '0x0') {
        throw new Error(`No contract found at address ${CONTRACT_ADDRESS}. Please verify the contract address.`);
      }
      console.log('Contract verified at address:', CONTRACT_ADDRESS);

      const userAddress = await signer.getAddress();
      console.log('User address:', userAddress);
      console.log('Metadata URI:', metadataURI);

    
      let useSingleParam = true;
      let estimatedGas;
      let tx;

      toast.loading("Validating transaction...", { id: loadingToast });
      
      try {
        await contract.mintBook.staticCall(metadataURI);
        console.log('Static call succeeded with single-parameter version (anyone can mint)');
        useSingleParam = true;
      } catch (singleParamError) {
        console.log('Single-parameter version failed, trying two-parameter version...');
        
        const twoParamABI = [
          {
            "inputs": [
              {
                "internalType": "address",
                "name": "author",
                "type": "address"
              },
              {
                "internalType": "string",
                "name": "metadataURI",
                "type": "string"
              }
            ],
            "name": "mintBook",
            "outputs": [],
            "stateMutability": "nonpayable",
            "type": "function"
          }
        ];
        
        const twoParamContract = new ethers.Contract(CONTRACT_ADDRESS, twoParamABI, signer);
        
        try {
          await twoParamContract.mintBook.staticCall(userAddress, metadataURI);
          console.log('Static call succeeded with two-parameter version');
          useSingleParam = false;
        } catch (twoParamError) {
          console.error("Both function signatures failed:");
          console.error("Single param error:", singleParamError);
          console.error("Two param error:", twoParamError);
          
          const errorMsg = twoParamError.message || twoParamError.reason || '';
          if (errorMsg.includes('Ownable') || errorMsg.includes('owner') || errorMsg.includes('OwnableUnauthorizedAccount')) {
            throw new Error("Only the contract owner can mint with this contract. Please deploy a new version of the contract that allows anyone to mint, or contact the contract owner.");
          }
          
          throw new Error(`Transaction would revert. Single param: ${singleParamError.message || 'unknown'}, Two param: ${twoParamError.message || 'unknown'}`);
        }
      }

      toast.loading("", { id: loadingToast });

      try {
        if (useSingleParam) {
          estimatedGas = await contract.mintBook.estimateGas(metadataURI);
        } else {
          const twoParamABI = [
            {
              "inputs": [
                { "internalType": "address", "name": "author", "type": "address" },
                { "internalType": "string", "name": "metadataURI", "type": "string" }
              ],
              "name": "mintBook",
              "outputs": [],
              "stateMutability": "nonpayable",
              "type": "function"
            }
          ];
          const twoParamContract = new ethers.Contract(CONTRACT_ADDRESS, twoParamABI, signer);
          estimatedGas = await twoParamContract.mintBook.estimateGas(userAddress, metadataURI);
        }
        console.log('Estimated gas:', estimatedGas.toString());
      } catch (estimateError) {
        console.error("Gas estimation failed:", estimateError);
        const errorMsg = estimateError.message || estimateError.reason || '';
        if (errorMsg.includes('Ownable') || errorMsg.includes('owner') || errorMsg.includes('OwnableUnauthorizedAccount')) {
          throw new Error("Only the contract owner can mint. Please deploy a new version of the contract that allows anyone to mint.");
        }
        throw new Error(`Gas estimation failed: ${estimateError.reason || estimateError.message}`);
      }

      console.log('Minting with metadata URI:', metadataURI);
      console.log('Using function signature:', useSingleParam ? 'mintBook(string)' : 'mintBook(address,string)');
      
      if (useSingleParam) {
        tx = await contract.mintBook(metadataURI, {
          gasLimit: (estimatedGas * 120n) / 100n // Add a 20% safety buffer
        });
      } else {
        const twoParamABI = [
          {
            "inputs": [
              { "internalType": "address", "name": "author", "type": "address" },
              { "internalType": "string", "name": "metadataURI", "type": "string" }
            ],
            "name": "mintBook",
            "outputs": [],
            "stateMutability": "nonpayable",
            "type": "function"
          }
        ];
        const twoParamContract = new ethers.Contract(CONTRACT_ADDRESS, twoParamABI, signer);
        tx = await twoParamContract.mintBook(userAddress, metadataURI, {
          gasLimit: (estimatedGas * 120n) / 100n // Add a 20% safety buffer
        });
      }

      toast.loading("...", { id: loadingToast });
      console.log('Transaction sent:', tx.hash);
      console.log('Transaction object:', {
        to: tx.to,
        from: tx.from,
        data: tx.data,
        value: tx.value?.toString()
      });
      
      const receipt = await tx.wait(1);
      console.log('Transaction confirmed:', receipt);

      toast.success("Book Minted Successfully!", { id: loadingToast });
      
      // Reset Form
      setFormData({ title: '', author: '', isbn: '', price: '', genre: '' });
      setCoverImage(null);
      setPdfFile(null);

    } catch (error) {
      console.error("MINT ERROR:", error);
      console.error("Error details:", {
        code: error.code,
        reason: error.reason,
        message: error.message,
        data: error.data,
        receipt: error.receipt
      });
      
      if (error.code === 4001 || error.code === 'ACTION_REJECTED' || error.message?.includes('user rejected') || error.message?.includes('User denied')) {
        toast.error("Transaction rejected by user", { id: loadingToast });
        return;
      }
      
      if (error.receipt && error.receipt.status === 0) {
        console.error("Transaction reverted. Receipt:", error.receipt);
        
        try {
          const signer = await provider.getSigner();
          const contract = new ethers.Contract(CONTRACT_ADDRESS, contractData.abi, signer);
          
          const metadataURI = error.transaction?.data ? 
            contract.interface.decodeFunctionData("mintBook", error.transaction.data)[0] : 
            "unknown";
          
          console.error("Failed metadata URI:", metadataURI);
          toast.error("Transaction reverted. The metadata URI may be invalid or the contract call failed.", { id: loadingToast });
        } catch (decodeError) {
          toast.error("Transaction reverted. Check console for details.", { id: loadingToast });
        }
        return;
      }
      
      if (error.receipt) {
        console.error("Transaction receipt:", error.receipt);
        toast.error("Transaction failed. Check console for details.", { id: loadingToast });
        return;
      }
      
      let message = error.reason || error.message || "Transaction failed";
      
      if (error.data) {
        try {
          const contract = new ethers.Contract(CONTRACT_ADDRESS, contractData.abi);
          const decoded = contract.interface.parseError(error.data);
          if (decoded) {
            message = `Contract error: ${decoded.name}`;
          }
        } catch {
        }
      }
      
      toast.error(`Error: ${message}`, { id: loadingToast });
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto bg-slate-900 border border-slate-800 p-8 rounded-2xl shadow-xl mt-10 text-white">
      <h2 className="text-2xl font-bold mb-6 text-blue-400">Upload & Mint Book NFT</h2>
      <form onSubmit={handleMint} className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <input name="title" placeholder="Book Title" value={formData.title} onChange={handleInputChange} required 
            className="bg-slate-800 border-slate-700 p-3 rounded-lg outline-none focus:ring-1 focus:ring-blue-500" />
          <input name="author" placeholder="Author Name" value={formData.author} onChange={handleInputChange} required 
            className="bg-slate-800 border-slate-700 p-3 rounded-lg outline-none focus:ring-1 focus:ring-blue-500" />
        </div>
        <div className="grid grid-cols-3 gap-4">
          <input name="isbn" placeholder="ISBN" value={formData.isbn} onChange={handleInputChange} required 
            className="bg-slate-800 border-slate-700 p-3 rounded-lg outline-none focus:ring-1 focus:ring-blue-500" />
          <input name="genre" placeholder="Genre" value={formData.genre} onChange={handleInputChange} required 
            className="bg-slate-800 border-slate-700 p-3 rounded-lg outline-none focus:ring-1 focus:ring-blue-500" />
          <input name="price" placeholder="Price (ETH)" value={formData.price} onChange={handleInputChange} required 
            className="bg-slate-800 border-slate-700 p-3 rounded-lg outline-none focus:ring-1 focus:ring-blue-500" />
        </div>
        <div className="flex flex-col gap-4 p-4 bg-slate-800 rounded-xl border border-dashed border-slate-600">
          <div>
            <label className="text-xs text-slate-400 block mb-1">Cover Image (JPG/PNG)</label>
            <input type="file" accept="image/*" onChange={(e) => setCoverImage(e.target.files[0])} className="text-sm" />
          </div>
          <div>
            <label className="text-xs text-slate-400 block mb-1">Book File (PDF)</label>
            <input type="file" accept=".pdf" onChange={(e) => setPdfFile(e.target.files[0])} className="text-sm" />
          </div>
        </div>
        <button type="submit" disabled={isUploading} 
          className={`w-full py-4 rounded-xl font-bold transition-all ${isUploading ? 'bg-slate-700' : 'bg-blue-600 hover:bg-blue-500 shadow-lg'}`}>
          {isUploading ? "Processing..." : "Mint Book NFT"}
        </button>
      </form>
    </div>
  );
}