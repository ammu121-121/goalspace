import type { Goal } from '../types/goal'
import type { Task } from '../types/task'
import { getTodayDateString } from './date'
import { isTaskCompleted } from './tasks'

export interface GoalProgressStats {
  completed: number
  total: number
  percent: number
}

export function getGoalLinkedTasks(goalId: string, tasks: Task[]): Task[] {
  return tasks.filter((task) => task.goalId === goalId)
}

export function getGoalMilestoneProgress(goal: Goal): GoalProgressStats {
  const total = goal.milestones.length
  const completed = goal.milestones.filter((m) => m.completed).length
  const percent =
    total === 0
      ? goal.status === 'completed'
        ? 100
        : 0
      : Math.round((completed / total) * 100)

  return { completed, total, percent }
}

export function getGoalTaskProgress(
  goalId: string,
  tasks: Task[],
  referenceDate: string = getTodayDateString(),
): GoalProgressStats {
  const linked = getGoalLinkedTasks(goalId, tasks).filter(
    (task) => !(task.type === 'routine' && task.paused),
  )
  const total = linked.length
  const completed = linked.filter((task) =>
    isTaskCompleted(task, referenceDate),
  ).length
  const percent = total === 0 ? 0 : Math.round((completed / total) * 100)

  return { completed, total, percent }
}
