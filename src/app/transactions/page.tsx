import { listTransactions } from '@/actions/transactions'
import { listCategories } from '@/actions/categories'
import { TransactionList } from '@/components/transactions/transaction-list'

export default async function TransactionsPage() {
  const [rows, categories] = await Promise.all([
    listTransactions(),
    listCategories(),
  ])
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Transactions</h1>
      <TransactionList rows={rows} categories={categories} />
    </div>
  )
}
