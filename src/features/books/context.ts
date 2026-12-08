import { useOutletContext } from 'react-router-dom'
import { canAdmin, canPost } from './useBooks'

export interface BooksContext { companyId: number; role: string }

/** The open organisation and what the current member may do in it. */
export function useBooks() {
  const ctx = useOutletContext<BooksContext>()
  return { ...ctx, base: `/companies/${ctx.companyId}`, canPost: canPost(ctx.role), canAdmin: canAdmin(ctx.role) }
}
