export class NotImplemented extends Error {
  constructor(method: string) {
    super(`Not implemented: ${method}`)
    this.name = 'NotImplemented'
  }
}
