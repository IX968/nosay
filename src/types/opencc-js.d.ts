declare module 'opencc-js' {
  type Locale = 'cn' | 'tw' | 'twp' | 'hk' | 't' | 'jp'
  interface ConverterOptions {
    from?: Locale
    to?: Locale
  }
  export function Converter(options: ConverterOptions): (text: string) => string
  export function CustomConverter(dict: [string, string][]): (text: string) => string
}
