"use client";

import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";

export function LogoutButton() {
  const logout = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    // Full navigation: clears the client router cache of this user's data.
    window.location.assign("/login");
  };

  return (
    <Button variant="outline" size="sm" onClick={logout}>
      Se déconnecter
    </Button>
  );
}
