import React from 'react';

export default function WalletConnect({ account, connect }) {
  return (
    <div className="bg-[linear-gradient(90deg,rgba(255,94,0,1)_60%,rgba(0,0,194,1)_85%,rgba(7,0,71,1)_100%)] p-6 shadow-md w-full mb-6 flex flex-col items-center rounded-xl">
      <h2 className="text-xl text-white font-bold mb-4">
        🔗 Wallet Connection
      </h2>

      {account ? (
        <div className="w-full text-center">
          <p className="text-green-400 font-semibold mb-2">✅ Connected</p>
          <div className="px-3 py-2 text-sm md:text-lg text-white break-all font-mono bg-black/20 rounded">
            {account}
          </div>
        </div>
      ) : (
        <button
          onClick={connect}
          className="bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700 shadow-md transition-all active:scale-95"
        >
          Connect MetaMask
        </button>
      )}
    </div>
  );
}