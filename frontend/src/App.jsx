import React, { useState } from 'react';
import Navbar from './assets/Navbar';
import WalletConnect from './assets/WalletConnect';
import Upload from './assets/Upload';
import toast, { Toaster } from 'react-hot-toast';
import Sell from './assets/Sell';
import Purchase from './assets/Purchase';
import MyLibrary from './assets/MyLibrary';
import AccountSwitcher from './assets/AccountSwitcher'; // Import the new component

export default function App() {
  const [account, setAccount] = useState(null);
  const [view, setView] = useState('home');

  // This function is no longer needed since AccountSwitcher handles it
  // Keep it for backward compatibility if needed elsewhere
  async function connectWallet() {
    if (window.ethereum) {
      try {
        const accounts = await window.ethereum.request({
          method: "eth_requestAccounts",
        });
        setAccount(accounts[0]);
        toast.success("Wallet connected successfully!");
      } catch (err) {
        console.error("User rejected connection:", err);
        toast.error("Connection rejected by user.");
      }
    } else {
      toast.error("⚠️ Please install MetaMask!");
    }
  }

  return (
    <div className="min-h-screen bg-slate-950">
      <Toaster position="top-right" reverseOrder={false} />
      
      {/* Update Navbar to pass the AccountSwitcher component */}
      <Navbar 
        account={account} 
        connect={connectWallet} 
        setPage={setView} 
        accountSwitcher={
          <AccountSwitcher 
            onAccountChange={setAccount} 
            initialAccount={account}
          />
        }
      />
      
      <main className="max-w-7xl mx-auto mt-10 px-4">
        {!account ? (
          <WalletConnect account={account} connect={connectWallet} />
        ) : (
          <>
            {view === 'home' && (
              <div className="text-center">
                <h1 className="text-3xl text-white font-bold mb-4">Welcome to Chain Academy</h1>
              </div>
            )}
            
            {view === 'upload' && <Upload account={account} />}
            {view === 'sell' && <Sell account={account} />}
            {view === 'purchase' && <Purchase account={account} />}
            {view === 'library' && <MyLibrary account={account} />}
          </>
        )}
      </main>
    </div>
  );
}