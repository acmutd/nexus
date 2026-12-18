export async function requestPasswordReset(email) {
  const response = await fetch('/api/email/sendPasswordReset', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: email.trim().toLowerCase() }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Failed to send reset email.');
  return data.message;
}
