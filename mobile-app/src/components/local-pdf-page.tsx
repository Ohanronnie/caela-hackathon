export function LocalPdfPage({
  uri,
  page,
  onError,
}: {
  uri: string;
  page: number;
  onError: () => void;
}) {
  return (
    <iframe
      title={`PDF page ${page}`}
      src={`${uri}#page=${page}&toolbar=0`}
      onError={onError}
      style={{
        width: "100%",
        height: "100%",
        border: 0,
        pointerEvents: "none",
      }}
    />
  );
}
