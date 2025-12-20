import { useState } from "react";

export default function MintBook({ onMint }) {
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [uri, setUri] = useState("");

  return (
    <div className="bg-gray-800 p-8 mt-10 rounded-xl shadow-lg max-w-xl mx-auto">
      <h2 className="text-xl font-bold text-white mb-6">Mint Book NFT</h2>

      <input
        className="w-full p-3 mb-4 rounded bg-gray-700 text-white"
        placeholder="Book Title"
        onChange={(e) => setTitle(e.target.value)}
      />

      <input
        className="w-full p-3 mb-4 rounded bg-gray-700 text-white"
        placeholder="Author"
        onChange={(e) => setAuthor(e.target.value)}
      />

      <input
        className="w-full p-3 mb-4 rounded bg-gray-700 text-white"
        placeholder="IPFS / Metadata URI"
        onChange={(e) => setUri(e.target.value)}
      />

      <button
        onClick={() => onMint(title, author, uri)}
        className="bg-purple-600 hover:bg-purple-700 w-full text-white p-3 rounded-lg mt-2"
      >
        Mint Book
      </button>
    </div>
  );
}
