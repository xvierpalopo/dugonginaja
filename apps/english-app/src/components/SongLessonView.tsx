'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { LessonPlayer } from '@/components/LessonPlayerView';
import { useLearning } from '@/components/providers/LearningProvider';
import { isCourseOpen } from '@/data/courses/registry';
import { courseOfWord, getSongLesson, reviewSteps } from '@/data/song-lessons';
import { t, uiLocale } from '@/lib/i18n';
import { REVIEW_LESSON_ID } from '@/lib/progress';
import { dueCards } from '@/lib/review';
import type { LessonItem } from '@/lib/types';

/** A song is a lesson with screens of its own. */
export function SongLessonView({ songId }: { songId: string }) {
  const router = useRouter();
  const { hydrated } = useLearning();
  const song = getSongLesson(songId)!;
  const open = isCourseOpen(song.courseId, uiLocale());
  useEffect(() => {
    if (hydrated && !open) router.replace('/lagu');
  }, [hydrated, open, router]);
  return hydrated && !open ? null : <LessonPlayer lesson={song.lesson} plan={{ kind: 'song', steps: song.steps, song }} />;
}

/** The words that are due today, in the course that is open. */
export function ReviewView() {
  const router = useRouter();
  const { hydrated, course, reviewDeck } = useLearning();
  // Fixed when the page opens: a right answer takes its card out of the deck.
  const [plan, setPlan] = useState<{ lesson: LessonItem; steps: ReturnType<typeof reviewSteps> } | null>(null);
  useEffect(() => {
    if (!hydrated || plan) return;
    const steps = reviewSteps(dueCards(reviewDeck).filter(({ wordId }) => courseOfWord(wordId) === course.id));
    if (steps.length === 0) return router.replace('/practice');
    setPlan({
      steps,
      lesson: { id: REVIEW_LESSON_ID, courseId: course.id, unitId: REVIEW_LESSON_ID, order: 0, level: 'A1', title: t('review.title'), summary: '', estimatedMinutes: 2, xpReward: 0, phrases: [], meaningQuiz: [], listenQuiz: [], orderQuiz: [] },
    });
  }, [hydrated, plan, reviewDeck, course.id, router]);
  return plan ? <LessonPlayer lesson={plan.lesson} plan={{ kind: 'review', steps: plan.steps }} /> : null;
}
