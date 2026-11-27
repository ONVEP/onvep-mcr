import Font from '#graphics/models/font'

export default class ListFonts {
  async handle(): Promise<Font[]> {
    return Font.query()
      .preload('asset')
      .orderBy('family', 'asc')
      .orderBy('weight', 'asc')
      .orderBy('style', 'asc')
  }
}
