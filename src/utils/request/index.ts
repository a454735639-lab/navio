import type { AxiosProgressEvent, AxiosResponse, GenericAbortSignal, RawAxiosRequestHeaders } from 'axios'
import request from './axios'
import { useAppStore, useAuthStore } from '@/store'

// const loginMessageShow = false
export interface HttpOption {
  url: string
  data?: unknown
  method?: string
  headers?: RawAxiosRequestHeaders
  onDownloadProgress?: (progressEvent: AxiosProgressEvent) => void
  signal?: GenericAbortSignal
  beforeRequest?: () => void
  afterRequest?: () => void
}

export interface Response<T = any> {
  data: T
  // message: string | null
  // status: string
  msg: string
  code: number
}

function http<T = any>(
  { url, data, method, headers, onDownloadProgress, signal, beforeRequest, afterRequest }: HttpOption,
) {
  const authStore = useAuthStore()
  const appStore = useAppStore()
  const successHandler = (res: AxiosResponse<Response<T>>) => {
    if (res.data.code === 0)
      return res.data

    return Promise.reject(res.data)
  }

  const failHandler = (error: Response<Error>) => {
    afterRequest?.()
    // 仅在开发环境打印，避免生产环境把响应体/敏感信息输出到 console
    if (import.meta.env.DEV)
      console.error(error)
    // message.error(t('common.networkError'), {
    //   duration: 50000,
    //   closable: true,
    // })
    throw new Error(error?.msg || 'Error')
  }

  beforeRequest?.()

  method = method || 'GET'

  const params = Object.assign(typeof data === 'function' ? data() : data ?? {}, {})
  const mergedHeaders: Record<string, unknown> = { ...(headers as Record<string, unknown> | undefined) }

  mergedHeaders.token = (mergedHeaders.token as string | undefined) || authStore.token
  mergedHeaders.lang = appStore.language
  return method === 'GET'
    ? request.get(url, { params, headers: mergedHeaders as RawAxiosRequestHeaders, signal, onDownloadProgress }).then(successHandler, failHandler)
    : request.post(url, params, { headers: mergedHeaders as RawAxiosRequestHeaders, signal, onDownloadProgress }).then(successHandler, failHandler)
}

export function get<T = any>(
  { url, data, method = 'GET', headers, onDownloadProgress, signal, beforeRequest, afterRequest }: HttpOption,
): Promise<Response<T>> {
  return http<T>({
    url,
    method,
    data,
    headers,
    onDownloadProgress,
    signal,
    beforeRequest,
    afterRequest,
  })
}

export function post<T = any>(
  { url, data, method = 'POST', headers, onDownloadProgress, signal, beforeRequest, afterRequest }: HttpOption,
): Promise<Response<T>> {
  return http<T>({
    url,
    method,
    data,
    headers,
    onDownloadProgress,
    signal,
    beforeRequest,
    afterRequest,
  })
}

export default post
