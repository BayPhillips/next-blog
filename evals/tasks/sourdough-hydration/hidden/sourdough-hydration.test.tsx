import { render, screen, fireEvent } from '@testing-library/react'
import SourdoughCalculator from '@/components/sourdough-calculator'

// Number inputs in render order: loaf size, number of loaves, then one % input per ingredient row.
const percentInputs = () => screen.getAllByRole('spinbutton').slice(2)
const setPercent = (index: number, value: string) =>
  fireEvent.change(percentInputs()[index], { target: { value } })
const FLOUR = 0
const WATER = 1
const STARTER = 2

describe('SourdoughCalculator hydration', () => {
  it('shows the default hydration', () => {
    render(<SourdoughCalculator />)
    // (70 + 20/2) / (100 + 20/2) = 72.727…
    expect(screen.getByTestId('hydration')).toHaveTextContent(/72\.7\s*%/)
  })

  it('updates when water and starter change', () => {
    render(<SourdoughCalculator />)
    setPercent(WATER, '80')
    // (80 + 10) / 110 = 81.818…
    expect(screen.getByTestId('hydration')).toHaveTextContent(/81\.8\s*%/)
    setPercent(STARTER, '0')
    expect(screen.getByTestId('hydration')).toHaveTextContent(/80\.0\s*%/)
  })

  it('ignores custom ingredients', () => {
    render(<SourdoughCalculator />)
    fireEvent.click(screen.getByRole('button', { name: /add custom ingredient/i }))
    setPercent(4, '50')
    expect(screen.getByTestId('hydration')).toHaveTextContent(/72\.7\s*%/)
  })

  it('shows a dash when there is no flour', () => {
    render(<SourdoughCalculator />)
    setPercent(FLOUR, '0')
    setPercent(STARTER, '0')
    expect(screen.getByTestId('hydration')).toHaveTextContent('—')
    expect(screen.getByTestId('hydration')).not.toHaveTextContent(/\d/)
  })
})
