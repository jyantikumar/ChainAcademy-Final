# Deploying BookNFT Contract

## Prerequisites

1. Make sure you have a Sepolia testnet account with ETH for gas fees
2. Set up your environment variables

## Deployment Steps

### 1. Set up your private key and RPC URL

You can use the Hardhat keystore to securely store your private key:

```bash
npx hardhat keystore set SEPOLIA_PRIVATE_KEY
```

Or set it as an environment variable in a `.env` file:
```
SEPOLIA_PRIVATE_KEY=your_private_key_here
SEPOLIA_RPC_URL=https://sepolia.infura.io/v3/your_key
```

### 2. Deploy to Sepolia

```bash
cd blockchain
npx hardhat ignition deploy --network sepolia ignition/modules/BookNFT.ts
```

### 3. Update the contract address in the frontend

After deployment, update the `CONTRACT_ADDRESS` in:
- `frontend/src/assets/Upload.jsx`
- `frontend/src/assets/Mint.jsx`
- `frontend/src/assets/Purchase.jsx`
- `frontend/src/assets/Sell.jsx`
- `frontend/src/assets/MyLibrary.jsx`
- Any other files that reference the contract address

### 4. Update the ABI

Copy the new ABI from:
`blockchain/ignition/deployments/chain-11155111/artifacts/BookNFTModule#BookNFT.json`

To:
`frontend/src/utils/BookNFT.json`

## Important Notes

- The current contract source code (`blockchain/contracts/BookNFT.sol`) allows **anyone to mint** (no `onlyOwner` restriction)
- Make sure you're deploying the latest version of the contract
- The deployment will create a new contract address - update all references in the frontend

