import { useCallback, useEffect, useState } from "react";

import { fetchSessionEmail } from "../services/account.service";

export interface SessionEmail {
  readonly email: string | null;
  readonly isChecking: boolean;
  readonly refresh: () => Promise<void>;
}

export function useSessionEmail(): SessionEmail {
  const [email, setEmail] = useState<string | null>(null);
  const [isChecking, setIsChecking] = useState(true);

  const refresh = useCallback(async () => {
    const value = await fetchSessionEmail();
    setEmail(value);
    setIsChecking(false);
  }, []);

  useEffect(() => {
    let active = true;
    void fetchSessionEmail().then((value) => {
      if (active) {
        setEmail(value);
        setIsChecking(false);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  return { email, isChecking, refresh };
}
