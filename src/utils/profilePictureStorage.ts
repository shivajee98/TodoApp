import { invoke } from "@tauri-apps/api/core";
import { generateUUID } from ".";
import { PFP_MAX_SIZE } from "../constants";

const isTauri = !!(window as any).__TAURI_INTERNALS__;

// initialize the database
export const initDB = (): Promise<void> => {
  return Promise.resolve(); // No-op for Tauri
};

// get profile picture from IndexedDB or Tauri
export const getProfilePictureFromDB = async (
  profilePicture: string | null,
): Promise<string | null> => {
  if (!profilePicture) return null;

  // If it's not a local file return as is
  if (!profilePicture.startsWith("LOCAL_FILE")) {
    return profilePicture;
  }

  if (isTauri) {
    try {
      const filename = profilePicture.replace("LOCAL_FILE_", "");
      const base64 = await invoke<string>("load_pfp", { filename });
      return `data:image/webp;base64,${base64}`;
    } catch (err) {
      console.error("Error fetching profile picture from Tauri:", err);
      return null;
    }
  }

  // Fallback to IndexedDB if not in Tauri (optional, but good for compatibility during transition)
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("profilePictureDB", 1);
    request.onsuccess = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      const transaction = db.transaction(["pictures"], "readonly");
      const store = transaction.objectStore("pictures");
      const getRequest = store.get("profilePicture");
      getRequest.onsuccess = () => resolve(getRequest.result || null);
      getRequest.onerror = () => reject(new Error("Failed to fetch from IndexedDB"));
    };
    request.onerror = () => reject(new Error("Failed to open IndexedDB"));
  });
};

// save profile picture to IndexedDB or Tauri
export const saveProfilePictureInDB = async (base64Image: string): Promise<string> => {
  const uuid = generateUUID();
  const filename = `${uuid}.webp`;

  if (isTauri) {
    try {
      await invoke("save_pfp", { base64Data: base64Image, filename });
      return "LOCAL_FILE_" + filename;
    } catch (err) {
      console.error("Error saving profile picture to Tauri:", err);
      throw err;
    }
  }

  return new Promise((resolve, reject) => {
    const request = indexedDB.open("profilePictureDB", 1);
    request.onsuccess = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      const transaction = db.transaction(["pictures"], "readwrite");
      const store = transaction.objectStore("pictures");
      const putRequest = store.put(base64Image, "profilePicture");
      putRequest.onsuccess = () => resolve("LOCAL_FILE_" + uuid);
      putRequest.onerror = () => reject(new Error("Failed to save to IndexedDB"));
    };
    request.onerror = () => reject(new Error("Failed to open IndexedDB"));
  });
};

// completely reset the storage
export const deleteProfilePictureFromDB = async (): Promise<void> => {
  if (isTauri) {
    // For simplicity, we could implement a 'delete_all_assets' command in Rust
    // but for now we'll just ignore or implement it later if needed.
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    const deleteRequest = indexedDB.deleteDatabase("profilePictureDB");
    deleteRequest.onsuccess = () => resolve();
    deleteRequest.onerror = () => reject(new Error("Failed to delete IndexedDB"));
  });
};

/**
 * Optimizes profile pictire with centered square crop and dynamic scaling (2x–3x of largest displayed pfp) based on device pixel ratio.
 * @param {File} file - Input image
 * @returns {Promise<Blob>} Optimized image
 */
export function optimizeProfilePicture(file: File): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const baseSize = 96; // largest displayed size of pfp in the ui (96x96)
    const dpr = window.devicePixelRatio > 2 ? 3 : 2;
    const targetSize = Math.round(baseSize * Math.min(dpr, 3)); // cap at 3x to avoid overscaling

    img.onload = () => {
      const side = Math.min(img.width, img.height);
      const offsetX = (img.width - side) / 2;
      const offsetY = (img.height - side) / 2;

      const canvas = document.createElement("canvas");
      canvas.width = targetSize;
      canvas.height = targetSize;

      const ctx = canvas.getContext("2d");
      if (!ctx) return reject("Canvas context failed");

      ctx.imageSmoothingQuality = "high"; // improve downscaling quality
      ctx.drawImage(img, offsetX, offsetY, side, side, 0, 0, targetSize, targetSize);

      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject("Blob creation failed");
        },
        file.type || "image/webp",
        0.85,
      );
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

export const ALLOWED_PFP_TYPES = ["image/png", "image/jpeg", "image/webp"];
// helper to validate file size
export const validateImageFile = (file: File): string | null => {
  if (!file.type.startsWith("image/")) {
    return "Please upload an image file.";
  }

  if (!ALLOWED_PFP_TYPES.includes(file.type)) {
    const allowedFormats = ALLOWED_PFP_TYPES.map((type) =>
      type.replace("image/", "").toUpperCase(),
    ).join(", ");
    return `Unsupported image format: ${file.type}. Allowed formats: ${allowedFormats}.`;
  }

  if (file.size > PFP_MAX_SIZE) {
    const formatMB = new Intl.NumberFormat("en-US", {
      style: "unit",
      unit: "megabyte",
      maximumFractionDigits: 2,
    });

    const fileSizeMB = file.size / (1024 * 1024);
    const maxSizeMB = PFP_MAX_SIZE / (1024 * 1024);
    return `File size is too large (${formatMB.format(fileSizeMB)}/${formatMB.format(maxSizeMB)})`;
  }

  return null;
};

// helper to convert file to base64
export const fileToBase64 = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
};
