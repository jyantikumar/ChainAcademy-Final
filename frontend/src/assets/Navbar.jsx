import React from 'react';

export default function Navbar({ account, connect, setPage, accountSwitcher }) {
  return (
    <nav className="p-4 border-b border-slate-800 bg-slate-900">
      <div className="max-w-7xl mx-auto flex justify-between items-center">
        {/* Logo/Brand */}
        <div className="flex items-center gap-4">
          <h1 className="text-xl font-bold text-white">Chain Academy</h1>
          
          {/* Navigation Links - only show when connected */}
          {account && (
            <div className="flex gap-2">
              <button
                onClick={() => setPage('home')}
                className="text-slate-300 hover:text-white px-3 py-2 rounded-lg hover:bg-slate-800 transition-colors"
              >
                Home
              </button>
              <button
                onClick={() => setPage('upload')}
                className="text-slate-300 hover:text-white px-3 py-2 rounded-lg hover:bg-slate-800 transition-colors"
              >
                Upload
              </button>
              <button
                onClick={() => setPage('sell')}
                className="text-slate-300 hover:text-white px-3 py-2 rounded-lg hover:bg-slate-800 transition-colors"
              >
                Sell
              </button>
              <button
                onClick={() => setPage('purchase')}
                className="text-slate-300 hover:text-white px-3 py-2 rounded-lg hover:bg-slate-800 transition-colors"
              >
                Purchase
              </button>
              <button
                onClick={() => setPage('library')}
                className="text-slate-300 hover:text-white px-3 py-2 rounded-lg hover:bg-slate-800 transition-colors"
              >
                My Library
              </button>
            </div>
          )}
        </div>

        {/* Account Switcher component */}
        <div className="flex items-center gap-4">
          {accountSwitcher}
        </div>
      </div>
    </nav>
  );
}