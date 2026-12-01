declare module 'yt-search' {
  interface YtSearchVideo {
    videoId?: string;
    title?: string;
    seconds?: number;
    timestamp?: string;
    views?: number;
    author?: { name?: string };
  }
  interface YtSearchResult {
    videos?: YtSearchVideo[];
  }
  function yts(query: string): Promise<YtSearchResult>;
  export default yts;
}
