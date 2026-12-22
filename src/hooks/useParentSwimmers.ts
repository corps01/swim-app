import { useAccountList } from './useAccountList'
import { fetchParentSwimmers } from '../lib/api/swimmers'

export function useParentSwimmers(parentId: string | undefined) {
  const { rows, ...status } = useAccountList(parentId, fetchParentSwimmers)
  return { swimmers: rows, ...status }
}
