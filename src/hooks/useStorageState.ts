import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";

type StorageType = "localStorage" | "sessionStorage";

const isTauri = !!(window as any).__TAURI_INTERNALS__;

export function useStorageState<T>(
  defaultValue: T,
  key: string,
  storageType: StorageType = "localStorage",
): [T, React.Dispatch<React.SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => {
    if (typeof window === "undefined") return defaultValue;

    const storage = window[storageType];
    const storedValue = storage.getItem(key);
    return storedValue !== null && storedValue !== undefined && storedValue !== "undefined"
      ? JSON.parse(storedValue)
      : defaultValue;
  });

  // Load from Tauri if applicable (only for the main user data)
  useEffect(() => {
    if (isTauri && key === "user" && storageType === "localStorage") {
      const loadData = async () => {
        try {
          const stored = await invoke<string>("load_data");
          if (stored) {
            setValue(JSON.parse(stored));
          }
        } catch (err) {
          console.error("Failed to load data from Tauri:", err);
        }
      };
      loadData();
    }
  }, [key, storageType]);

  // Update storage whenever the key or value changes
  useEffect(() => {
    const storage = window[storageType];
    storage.setItem(key, JSON.stringify(value));

    if (isTauri && key === "user" && storageType === "localStorage") {
      invoke("save_data", { data: JSON.stringify(value) }).catch((err) =>
        console.error("Failed to save data to Tauri:", err),
      );
    }
  }, [key, value, storageType]);

  // Listen for storage events and update state if the key matches
  useEffect(() => {
    const handleStorageChange = (event: StorageEvent) => {
      if (event.key === key && event.newValue !== null && event.key !== "") {
        setValue(JSON.parse(event.newValue));
      }
    };

    window.addEventListener("storage", handleStorageChange);

    return () => {
      window.removeEventListener("storage", handleStorageChange);
    };
  }, [key]);

  return [value, setValue];
}
