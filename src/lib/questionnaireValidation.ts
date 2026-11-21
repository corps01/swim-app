import { isLastMealQuestion, isSleepHoursQuestion, parseMealClock, parseSleepHours } from './budsFitness'
import type { FormTemplateQuestion } from '../types/questionnaire'

export function questionnaireAnswerErrors(questions: FormTemplateQuestion[], answers: Record<string, string>): Record<string, string> {
  const errors: Record<string, string> = {}
  for (const question of questions) {
    const value = (answers[question.questionId] ?? '').trim()
    if (!question.isRequired && !value) continue
    if (question.inputType === 'yes_no' && value !== 'yes' && value !== 'no') {
      errors[question.questionId] = 'Choose yes or no.'
    } else if (question.inputType === 'select' && !question.options.includes(value)) {
      errors[question.questionId] = question.options.length ? 'Choose an option.' : 'This question has no options yet.'
    } else if (!value) {
      errors[question.questionId] = 'This answer is required.'
    } else if (isLastMealQuestion(question.questionText) && !parseMealClock(value)) {
      errors[question.questionId] = 'Enter a time like 7:30 AM or 07:30.'
    } else if (isSleepHoursQuestion(question.questionText) && parseSleepHours(value) == null) {
      errors[question.questionId] = 'Enter hours of sleep, from 0 to 24.'
    }
  }
  return errors
}
