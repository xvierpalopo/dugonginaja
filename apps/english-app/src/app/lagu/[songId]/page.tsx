import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SONG_LESSONS } from '@dugongin/bridge';
import { SongLessonView } from '@/components/SongLessonView';

type Props = { params: Promise<{ songId: string }> };

export const generateStaticParams = () => SONG_LESSONS.map(({ id }) => ({ songId: id }));
const songOf = async ({ params }: Props) => {
  const { songId } = await params;
  return SONG_LESSONS.find(({ id }) => id === songId);
};

export async function generateMetadata(props: Props): Promise<Metadata> {
  const song = await songOf(props);
  return song ? { title: `Belajar dari ${song.title} · DugonginBahasa` } : {};
}

export default async function SongLessonPage(props: Props) {
  const song = await songOf(props);
  if (!song) notFound();
  return <SongLessonView key={song.id} songId={song.id} />;
}
