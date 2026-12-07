export function Button({ variant = 'primary', className = '', ...props }) {
  return <button className={`button button-${variant} ${className}`} {...props} />
}
export function Card({ as: Element = 'section', className = '', ...props }) {
  return <Element className={`ui-card ${className}`} {...props} />
}
export function Status({ tone = 'neutral', children }) {
  return <span className={`status-indicator status-${tone}`}>{children}</span>
}
export function Input({ className = '', ...props }) {
  return <input className={`ui-input ${className}`} {...props} />
}
export function Table({ children, ...props }) {
  return <div className="table-wrap"><table className="table" {...props}>{children}</table></div>
}
