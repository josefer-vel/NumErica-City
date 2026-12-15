export async function getEvidenceBlob(ref: string, token: string, signal?: AbortSignal): Promise<Blob> {
  if (!/^\/api\/uploads\/[a-z\d_-]+\.(?:png|jpe?g|webp|xlsx|xls)$/i.test(ref)) {
    throw new Error('Referencia de evidencia inválida.');
  }
  const response = await fetch(ref, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', signal });
  if (!response.ok) throw new Error('No se pudo abrir la evidencia. Revisa la sesión e inténtalo nuevamente.');
  return response.blob();
}
