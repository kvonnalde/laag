import type { ReactNode } from 'react'

export function Receipt({ title, subjectLabel, subject, label, children }: {
  title: string
  subjectLabel: string
  subject: string
  label: string
  children: ReactNode
}) {
  return <section className="expense-receipt" aria-label={label}>
    <header className="receipt-header">
      <div><span>LAAG</span><h3>{title}</h3></div>
      <div><span>{subjectLabel}</span><strong>{subject}</strong></div>
    </header>
    {children}
  </section>
}
