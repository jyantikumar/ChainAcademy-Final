import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';

export default function AccountSwitcher({ onAccountChange, initialAccount }) {
  const [accounts, setAccounts] = useState([]);
  const [selectedAccount, setSelectedAccount] = useState(initialAccount || '');
  const [isConnecting, setIsConnecting] = useState(false);
  const [isLoadingAccounts, setIsLoadingAccounts] = useState(false);

  // Check for existing connection on mount
  useEffect(() => {
    const init = async () => {
      await checkExistingConnection();
    };
    
    init();
    
    // Listen for account changes from MetaMask - THIS IS CRITICAL
    if (window.ethereum) {
      window.ethereum.on('accountsChanged', handleAccountsChanged);
      window.ethereum.on('chainChanged', () => {
        window.location.reload();
      });
    }

    return () => {
      if (window.ethereum) {
        window.ethereum.removeListener('accountsChanged', handleAccountsChanged);
        window.ethereum.removeListener('chainChanged', () => window.location.reload());
      }
    };
  }, []);

  const checkExistingConnection = async () => {
    try {
      if (window.ethereum) {
        const accounts = await window.ethereum.request({
          method: 'eth_accounts',
        });
        
        if (accounts.length > 0) {
          const address = accounts[0];
          setSelectedAccount(address);
          setAccounts([address]); // Only show the currently connected account
          if (onAccountChange) {
            onAccountChange(address);
          }
        }
      }
    } catch (err) {
      console.error("Error checking existing connection:", err);
    }
  };

  const handleAccountsChanged = async (newAccounts) => {
    console.log('MetaMask accounts changed:', newAccounts);
    
    if (newAccounts.length === 0) {
      // User disconnected
      setAccounts([]);
      setSelectedAccount('');
      if (onAccountChange) {
        onAccountChange('');
      }
      toast.info("Wallet disconnected");
    } else {
      // User switched accounts in MetaMask
      const currentAccount = newAccounts[0];
      setSelectedAccount(currentAccount);
      setAccounts([currentAccount]); 
      
      if (onAccountChange) {
        onAccountChange(currentAccount);
      }
      
      toast.success(`Connected to: ${formatAddress(currentAccount)}`);
    }
  };

  const connectWallet = async () => {
    if (!window.ethereum) {
      toast.error("Please install MetaMask!");
      window.open('https://metamask.io/download/', '_blank');
      return;
    }

    setIsConnecting(true);
    const notification = toast.loading("Connecting wallet...");

    try {
      const accounts = await window.ethereum.request({
        method: 'eth_requestAccounts',
      });
      
      if (accounts.length > 0) {
        const address = accounts[0];
        setSelectedAccount(address);
        setAccounts([address]);
        
        if (onAccountChange) {
          onAccountChange(address);
        }

        toast.success(`Connected: ${formatAddress(address)}`, { id: notification });
      }
    } catch (err) {
      console.error("Error connecting wallet:", err);
      let errorMessage = "Failed to connect wallet";
      
      if (err.code === 4001) {
        errorMessage = "Connection rejected by user";
      } else if (err.code === -32002) {
        errorMessage = "Wallet connection already pending";
      }
      
      toast.error(errorMessage, { id: notification });
    } finally {
      setIsConnecting(false);
    }
  };

  // Remove switchAccount function - MetaMask doesn't allow this

  const disconnectWallet = async () => {
    // Note: MetaMask doesn't support true disconnect via API
    // We just clear local state
    setAccounts([]);
    setSelectedAccount('');
    
    if (onAccountChange) {
      onAccountChange('');
    }
    
    toast.info("Wallet disconnected from app");
  };

  const formatAddress = (address) => {
    if (!address) return '';
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
  };

  const copyToClipboard = (address) => {
    navigator.clipboard.writeText(address);
    toast.success("Address copied to clipboard!");
  };

  return (
    <div className="relative">
      {!selectedAccount ? (
        <button
          onClick={connectWallet}
          disabled={isConnecting}
          className="bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-lg flex items-center gap-2 transition-colors disabled:opacity-50"
        >
          {isConnecting ? (
            <>
              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
              Connecting...
            </>
          ) : (
            <>
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
              Connect Wallet
            </>
          )}
        </button>
      ) : (
        <div className="flex items-center gap-2">
          {/* Account Info */}
          <div className="flex items-center gap-2 bg-slate-800 px-3 py-2 rounded-lg">
            <div className="w-2 h-2 bg-green-500 rounded-full"></div>
            <span className="text-slate-300 font-mono text-sm">
              {formatAddress(selectedAccount)}
            </span>
          </div>

          {/* Info Tooltip - explain how to switch */}
          <div className="relative group">
            <button
              className="bg-slate-700 hover:bg-slate-600 px-3 py-2 rounded-lg transition-colors"
              title="Switch accounts in MetaMask"
            >
              <svg className="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </button>
            
           
          </div>

         
        </div>
      )}
    </div>
  );
}