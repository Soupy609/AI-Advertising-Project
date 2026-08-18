import AdGenerator from "@/components/AdGenerator";

export default function Home() {
  return (
    <main>
      <h1>Social Ad Generator</h1>
      <p className="subtitle">
        Describe what you&apos;re advertising, pick a platform, and get copy-ready text
        and an image — no account, no editing required.
      </p>
      <AdGenerator />
    </main>
  );
}
