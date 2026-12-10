#!/usr/bin/env bash
# Exact caller and scenario mapping; never select a default on invalid input.
set -euo pipefail

test "${CI:-}" = true
test "${GITHUB_REPOSITORY:-}" = solqaryn/Solqaryn
test "${GITHUB_REF:-}" = refs/heads/qa
test "${GITHUB_EVENT_NAME:-}" = push
test "${GITHUB_RUN_ATTEMPT:-}" = 1
# Lote 14 combines only the two previously established populated cases.
case "${LOTE14_LISTAS-false}" in
  true)
    test "${GITHUB_WORKFLOW:-}:${RECEIPT_LIST_ONLY:-}:${RECEIPT_FORM_ONLY:-}:${RECEIPT_ORDERS_RETRY_ONLY:-}:${RECEIPT_EVALUATION_ONLY:-}" = 'QA - Cierre coordinado integral:false:false:false:false'
    printf '%s\n' 'receipt-list poblado paginacion filtros y recuperacion$|evaluation populated list detail and generation$'
    exit 0 ;;
  false) ;;
  *) echo 'QA_RECEIPT_INVOCATION_BLOCKED: invalid batch flag' >&2; exit 1 ;;
esac
# Existing recovery callers omit this new input; only an explicit true selects evaluations.
case "${RECEIPT_EVALUATION_ONLY-false}" in
  true)
    test "${GITHUB_WORKFLOW:-}:${RECEIPT_LIST_ONLY:-}:${RECEIPT_FORM_ONLY:-}:${RECEIPT_ORDERS_RETRY_ONLY:-}" = 'QA - Cierre coordinado integral:false:false:false'
    printf '%s\n' 'evaluation populated list detail and generation$'
    exit 0 ;;
  false) ;;
  *) echo 'QA_RECEIPT_INVOCATION_BLOCKED: invalid evaluation flag' >&2; exit 1 ;;
esac
case "${GITHUB_WORKFLOW:-}:${RECEIPT_LIST_ONLY:-}:${RECEIPT_FORM_ONLY:-}:${RECEIPT_ORDERS_RETRY_ONLY:-}" in
  'QA - Cierre coordinado integral:true:false:false') printf '%s\n' 'receipt-list ' ;;
  'QA - Cierre coordinado integral:false:true:false') printf '%s\n' 'receipt-form |receipt-integral Crear$' ;;
  'QA - Cierre coordinado integral:false:false:false') printf '%s\n' 'receipt-integral ' ;;
  'QA - Recuperacion causal del catalogo de ordenes:false:false:true') printf '%s\n' 'receipt-form catalogo completo de ordenes aprobadas$' ;;
  *) echo 'QA_RECEIPT_INVOCATION_BLOCKED: unexpected caller or scenario flags' >&2; exit 1 ;;
esac
