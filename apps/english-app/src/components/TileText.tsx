/** Word tile; scripts most Indonesians cannot read yet carry their reading underneath. */
export function TileText({ token, reading }: { token: string; reading?: string }) {
  if (!reading) return token;
  return (
    <span className="flex flex-col items-center leading-tight">
      <span>{token}</span>
      <span lang="id" dir="ltr" className="text-[11px] font-semibold opacity-75">
        {reading}
      </span>
    </span>
  );
}
