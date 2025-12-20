import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("BookNFTModule", (m) => {
  const book = m.contract("BookNFT");
  return { book };
});
