import React from 'react';

export default function WalletConnect({ connect }) {
  return (
    <div className="text-center py-12">
      <div className="max-w-md mx-auto">
        <h2 className="text-2xl font-bold text-white mb-4">Welcome to Chain Academy</h2>
        <p className="text-slate-400 mb-8">
          Connect your wallet to upload, sell, purchase, and manage your book NFTs.
        </p>
        <button
          onClick={connect}
          className="bg-blue-600 hover:bg-blue-500 text-white px-6 py-3 rounded-lg font-semibold transition-colors"
        >
          Connect Wallet to Get Started
        </button>
      </div>
    </div>
  );
}