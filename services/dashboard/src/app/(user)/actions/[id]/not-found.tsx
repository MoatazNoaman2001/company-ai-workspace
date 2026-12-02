import Link from 'next/link';

export default function NotFound() {
  return (
    <>
      <h1>Not found</h1>
      <p className="muted">This request does not exist, or it is not yours.</p>
      <p><Link href="/actions">Back to My pending actions</Link></p>
    </>
  );
}
