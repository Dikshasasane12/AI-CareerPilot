import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { initialApplications } from "../data/sampleData";

const AppDataContext = createContext(null);
const APPLICATIONS_KEY = "careerpilot-applications";

function loadApplications() {
  const stored = window.localStorage.getItem(APPLICATIONS_KEY);
  if (!stored) return initialApplications;

  try {
    const parsed = JSON.parse(stored);
    if (Array.isArray(parsed)) return parsed;
    console.error("Saved applications were not an array; using sample applications.");
  } catch (error) {
    console.error("Could not read saved applications; using sample applications.", error);
  }
  return initialApplications;
}

export function AppDataProvider({ children }) {
  const [applications, setApplications] = useState(loadApplications);

  useEffect(() => {
    window.localStorage.setItem(APPLICATIONS_KEY, JSON.stringify(applications));
  }, [applications]);

  const value = useMemo(
    () => ({
      applications,
      addApplication: (application) =>
        setApplications((current) => [{ ...application, id: crypto.randomUUID() }, ...current]),
      updateApplication: (id, updates) =>
        setApplications((current) =>
          current.map((application) =>
            application.id === id ? { ...application, ...updates } : application,
          ),
        ),
    }),
    [applications],
  );

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData() {
  const context = useContext(AppDataContext);
  if (!context) throw new Error("useAppData must be used within AppDataProvider.");
  return context;
}
