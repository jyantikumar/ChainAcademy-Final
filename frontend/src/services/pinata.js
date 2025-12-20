const PINATA_JWT = import.meta.env.VITE_PINATA_JWT; // Updated prefix

export async function uploadFileToIPFS(file) {
  if (!PINATA_JWT) {
    throw new Error("Pinata JWT is missing. Check your .env file and ensure it starts with VITE_");
  }

  const formData = new FormData();
  formData.append("file", file);

  const res = await fetch("https://api.pinata.cloud/pinning/pinFileToIPFS", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${PINATA_JWT}`,
    },
    body: formData,
  });

  if (!res.ok) {
    const errorData = await res.json();
    throw new Error(`File upload failed: ${errorData.error?.details || res.statusText}`);
  }
  
  const data = await res.json();
  // Return only the CID so callers can decide how to format the URI
  return data.IpfsHash;
}

export async function uploadJSONToIPFS(json) {
  if (!PINATA_JWT) {
    throw new Error("Pinata JWT is missing.");
  }

  const res = await fetch("https://api.pinata.cloud/pinning/pinJSONToIPFS", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${PINATA_JWT}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(json),
  });

  if (!res.ok) {
    const errorData = await res.json();
    throw new Error(`JSON upload failed: ${errorData.error?.details || res.statusText}`);
  }

  const data = await res.json();
  return data.IpfsHash;
}