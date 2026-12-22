// Modified by Op BOREAL (ADR 0006): Uppy's own strings come from the language files
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import Uppy from '@uppy/core'
import '@uppy/core/css/style.min.css'
import '@uppy/dashboard/css/style.min.css'
import { useUppyEvent } from '@uppy/react'
import Dashboard from '@uppy/react/dashboard'
import classNames from 'classnames'
import { useTranslation } from 'react-i18next'
import i18n, { intlLocale } from '~/lib/i18n'
import './index.css' // Custom styles for the uploader

/*
 * Uppy (core and Dashboard) ships its own English strings. These maps point each
 * Uppy string at a key under `content:uploader`. The language files use {{name}}
 * placeholders; Uppy wants %{name}, and %{smart_count} for counts ({{n}} here).
 */
type UppyLocale = {
  strings: Record<string, string | Record<number, string>>
  pluralize: (n: number) => number
}

const UPPY_STRINGS: Record<string, string> = {
  dashboardTitle: 'dashboardTitle',
  addMoreFiles: 'addMoreFiles',
  addingMoreFiles: 'addingMoreFiles',
  addMore: 'addMore',
  back: 'back',
  cancel: 'cancel',
  done: 'done',
  save: 'save',
  removeFile: 'removeFile',
  editFile: 'editFile',
  error: 'error',
  myDevice: 'myDevice',
  dropHint: 'dropHint',
  dropPasteFiles: 'dropPasteFiles',
  browseFiles: 'browseFiles',
  uploadComplete: 'uploadComplete',
  uploadPaused: 'uploadPaused',
  resumeUpload: 'resumeUpload',
  pauseUpload: 'pauseUpload',
  retryUpload: 'retryUpload',
  cancelUpload: 'cancelUpload',
  poweredBy: 'poweredBy',
  uploading: 'uploading',
  complete: 'complete',
  uploadFailed: 'uploadFailed',
  paused: 'paused',
  retry: 'retry',
  pause: 'pause',
  resume: 'resume',
  dataUploadedOfTotal: 'dataUploadedOfTotal',
  dataUploadedOfUnknown: 'dataUploadedOfUnknown',
  xTimeLeft: 'timeLeft',
  upload: 'upload',
  showErrorDetails: 'showErrorDetails',
  aggregateExceedsSize: 'aggregateExceedsSize',
  exceedsSize: 'exceedsSize',
  inferiorSize: 'inferiorSize',
  youCanOnlyUploadFileTypes: 'onlyFileTypes',
  noMoreFilesAllowed: 'noMoreFilesAllowed',
  noDuplicates: 'noDuplicates',
  failedToUpload: 'failedToUpload',
  noInternetConnection: 'noInternetConnection',
  connectedToInternet: 'connectedToInternet',
  emptyFolderAdded: 'emptyFolderAdded',
  folderAlreadyAdded: 'folderAlreadyAdded',
  additionalRestrictionsFailed: 'additionalRestrictionsFailed',
  unnamed: 'unnamed',
  loading: 'loading',
  pleaseWait: 'pleaseWait',
}

// Strings with a singular and a plural form (keys ending in _one / _other).
const UPPY_PLURALS: Record<string, string> = {
  xFilesSelected: 'filesSelected',
  uploadingXFiles: 'uploadingFiles',
  processingXFiles: 'processingFiles',
  filesUploadedOfTotal: 'filesUploadedOfTotal',
  uploadXFiles: 'uploadFiles',
  uploadXNewFiles: 'uploadNewFiles',
  xMoreFilesAdded: 'moreFilesAdded',
  youCanOnlyUploadX: 'onlyUploadX',
  youHaveToAtLeastSelectX: 'selectAtLeastX',
  folderAdded: 'folderAdded',
  addBulkFilesFailed: 'addBulkFilesFailed',
}

const UPPY_PLACEHOLDERS = {
  n: '%{smart_count}',
  number: '%{count}',
  browseFiles: '%{browseFiles}',
  file: '%{file}',
  fileName: '%{fileName}',
  folder: '%{folder}',
  size: '%{size}',
  sizeAllowed: '%{sizeAllowed}',
  types: '%{types}',
  complete: '%{complete}',
  total: '%{total}',
  time: '%{time}',
  uppy: '%{uppy}',
}

/** Uppy locale in the dashboard's current language. Call when the text is needed. */
export function buildUppyLocale(): UppyLocale {
  const tr = (key: string) => i18n.t(`content:uploader.${key}`, UPPY_PLACEHOLDERS)
  const strings: UppyLocale['strings'] = {}
  for (const [uppyKey, key] of Object.entries(UPPY_STRINGS)) strings[uppyKey] = tr(key)
  for (const [uppyKey, key] of Object.entries(UPPY_PLURALS)) {
    strings[uppyKey] = { 0: tr(`${key}_one`), 1: tr(`${key}_other`) }
  }
  const rules = new Intl.PluralRules(intlLocale())
  return { strings, pluralize: (n: number) => (rules.select(n) === 'one' ? 0 : 1) }
}

/** Re-applies Uppy's strings when the dashboard language changes. */
export function useUppyLocale(uppy: { setOptions: (opts: { locale: UppyLocale }) => void }) {
  const { i18n: i18nInstance } = useTranslation('content')
  const language = i18nInstance.language
  const applied = useRef(language)
  useEffect(() => {
    if (applied.current === language) return
    applied.current = language
    uppy.setOptions({ locale: buildUppyLocale() })
  }, [uppy, language])
}

interface FileUploaderProps {
  minFiles?: number // minimum number of files required
  maxFiles?: number
  maxFileSize?: number // in bytes, e.g., 10485760 for 10MB
  fileTypes?: string[] // e.g., ['image/*', 'application/pdf']
  disabled?: boolean
  onUpload: (files: FileList) => void
  className?: string
}

export interface FileUploaderRef {
  clear: () => void
}

/**
 * A drag-and-drop (or click) file upload area with customizations for
 * multiple and maximum numbers of files.
 */
const FileUploader = forwardRef<FileUploaderRef, FileUploaderProps>((props, ref) => {
  const {
    minFiles = 0,
    maxFiles = 1,
    maxFileSize = 104857600, // default to 100MB
    fileTypes,
    disabled = false,
    onUpload,
    className,
  } = props

  const [uppy] = useState(() => {
    const uppy = new Uppy({
      debug: true,
      locale: buildUppyLocale(),
      restrictions: {
        maxFileSize: maxFileSize,
        minNumberOfFiles: minFiles,
        maxNumberOfFiles: maxFiles,
        allowedFileTypes: fileTypes || undefined,
      },
    })
    return uppy
  })

  useUppyLocale(uppy)

  useImperativeHandle(ref, () => ({
    clear: () => {
      uppy.clear()
    },
  }))

  useUppyEvent(uppy, 'state-update', (_, newState) => {
    const stateFiles = Object.values(newState.files)

    const dataTransfer = new DataTransfer()
    stateFiles.forEach((file) => {
      if (file.data) {
        if (file.data instanceof File) {
          dataTransfer.items.add(file.data)
        } else if (file.data instanceof Blob) {
          const newFile = new File(
            [file.data],
            file.name || `${crypto.randomUUID()}.${file.extension}`,
            {
              type: file.type,
              lastModified: new Date().getTime(),
            }
          )
          dataTransfer.items.add(newFile)
        }
      }
    })

    const fileList = dataTransfer.files
    onUpload(fileList) // Always send new file list even if empty
  })

  return (
    <Dashboard
      uppy={uppy}
      width={'100%'}
      height={'250px'}
      hideUploadButton
      disabled={disabled}
      className={classNames(className)}
    />
  )
})

FileUploader.displayName = 'FileUploader'

export default FileUploader
