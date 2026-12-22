import { notFound } from 'next/navigation';
import { LessonPlayerView } from '@/components/LessonPlayerView';
import { getAllLessons, getLessonById } from '@/data/curriculum';

export function generateStaticParams() {
  return getAllLessons().map((lesson) => ({ lessonId: lesson.id }));
}

export default async function LearnLessonPage({
  params,
}: {
  params: Promise<{ lessonId: string }>;
}) {
  const { lessonId } = await params;
  if (!getLessonById(lessonId)) notFound();
  return <LessonPlayerView key={lessonId} lessonId={lessonId} />;
}
