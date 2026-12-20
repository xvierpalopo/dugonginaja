import { notFound } from 'next/navigation';
import { LessonPlayerView } from '@/components/LessonPlayerView';
import { ALL_LESSONS, getLessonById } from '@/data/curriculum';

export function generateStaticParams() {
  return ALL_LESSONS.map((lesson) => ({ lessonId: lesson.id }));
}

export default async function LearnLessonPage({
  params,
}: {
  params: Promise<{ lessonId: string }>;
}) {
  const { lessonId } = await params;
  const resolved = getLessonById(lessonId);
  if (!resolved) {
    notFound();
  }
  return (
    <LessonPlayerView
      unit={resolved.unit}
      lesson={resolved.lesson}
      nextLesson={resolved.nextLesson}
    />
  );
}
