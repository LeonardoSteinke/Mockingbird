import { useEffect } from "react";

const client = import.meta.env.VITE_ADSENSE_CLIENT;
const slot = import.meta.env.VITE_ADSENSE_LOGIN_SLOT;

export function AdSenseBanner() {
  useEffect(() => {
    if (!client) return;

    const existingScript = document.querySelector<HTMLScriptElement>(
      "script[data-mockingbird-adsense]",
    );

    if (!existingScript) {
      const script = document.createElement("script");
      script.async = true;
      script.crossOrigin = "anonymous";
      script.dataset.mockingbirdAdsense = "true";
      script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
      document.head.appendChild(script);
    }

    if (!slot) return;

    window.adsbygoogle = window.adsbygoogle || [];
    window.adsbygoogle.push({});
  }, []);

  if (!client || !slot) return null;

  return (
    <aside className="mx-auto mt-6 w-full max-w-md" aria-label="Publicidade">
      <p className="mb-1 text-center text-[10px] uppercase tracking-wide text-muted-foreground">
        Publicidade
      </p>
      <ins
        className="adsbygoogle block min-h-[90px] w-full overflow-hidden rounded-md"
        data-ad-client={client}
        data-ad-slot={slot}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </aside>
  );
}
