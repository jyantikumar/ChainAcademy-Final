// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

import "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

contract BookNFT is ERC721URIStorage, Ownable {
    uint256 public nextTokenId;
    
    mapping(uint256 => uint256) public bookPrices;
    mapping(uint256 => bool) public isForSale;

    event BookMinted(uint256 indexed tokenId, address indexed author, string metadataURI);
    event BookListed(uint256 indexed tokenId, uint256 price);
    event BookSold(uint256 indexed tokenId, address indexed buyer, address indexed seller, uint256 price);

    constructor() ERC721("BookNFT", "BOOK") Ownable(msg.sender) {}

    // Anyone can mint to themselves
    function mintBook(string memory metadataURI) external {
        uint256 tokenId = nextTokenId;
        _safeMint(msg.sender, tokenId);
        _setTokenURI(tokenId, metadataURI);
        
        emit BookMinted(tokenId, msg.sender, metadataURI);
        nextTokenId++;
    }

    function listBookForSale(uint256 tokenId, uint256 price) external {
        require(ownerOf(tokenId) == msg.sender, "You do not own this book");
        require(price > 0, "Price must be greater than zero");
        
        bookPrices[tokenId] = price;
        isForSale[tokenId] = true;

        emit BookListed(tokenId, price);
    }

    function buyBook(uint256 tokenId) external payable {
        require(isForSale[tokenId], "This book is not for sale");
        require(msg.value >= bookPrices[tokenId], "Insufficient funds sent");

        address seller = ownerOf(tokenId);
        uint256 price = bookPrices[tokenId];

        isForSale[tokenId] = false;
        bookPrices[tokenId] = 0;

    
        require(
            getApproved(tokenId) == address(this) || isApprovedForAll(seller, address(this)),
            "Contract not approved to transfer this token"
        );
        
        // Transfer the NFT from seller to buyer
        _transfer(seller, msg.sender, tokenId);

        // Transfer payment to seller
        (bool success, ) = payable(seller).call{value: price}("");
        require(success, "Transfer to seller failed");

        if (msg.value > price) {
            payable(msg.sender).transfer(msg.value - price);
        }

        emit BookSold(tokenId, msg.sender, seller, price);
    }

    function cancelListing(uint256 tokenId) external {
        require(ownerOf(tokenId) == msg.sender, "Not the owner");
        isForSale[tokenId] = false;
        bookPrices[tokenId] = 0;
    }

    function needsApproval(uint256 tokenId) external view returns (bool) {
        address seller = ownerOf(tokenId);
        return getApproved(tokenId) != address(this) && !isApprovedForAll(seller, address(this));
    }
}