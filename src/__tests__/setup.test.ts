// Simple test to verify Jest setup works
describe('Jest Setup', () => {
  test('should run basic test', () => {
    expect(2 + 2).toBe(4)
  })

  test('should handle async operations', async () => {
    const result = await Promise.resolve(42)
    expect(result).toBe(42)
  })
})