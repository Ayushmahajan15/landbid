import { useEffect, useState } from 'react'

// The current time, updated every second, for countdowns.
export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(timer)
  }, [intervalMs])
  return now
}

// Where an auction is in its life. "Live" is worked out from the times,
// exactly like the backend does.
export function auctionPhase(auction, now) {
  if (auction.status === 'completed') return 'closed'
  if (auction.status === 'cancelled') return 'cancelled'
  if (now < Date.parse(auction.start_time)) return 'upcoming'
  if (now < Date.parse(auction.end_time)) return 'live'
  return 'ending' // time is up; the closing job will finish it within 30 s
}

export const PHASE_LABELS = {
  upcoming: 'Starts soon',
  live: 'Live',
  ending: 'Ended – finalising',
  closed: 'Closed',
  cancelled: 'Cancelled',
}

// The smallest bid the backend will accept next.
export function nextMinimumBid(auction) {
  return auction.current_bid_paise === null
    ? auction.starting_price_paise
    : auction.current_bid_paise + auction.min_increment_paise
}

// 3725000 ms -> "1h 02m 05s"
export function formatDuration(ms) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const days = Math.floor(total / 86400)
  const hours = Math.floor((total % 86400) / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  const pad = (n) => String(n).padStart(2, '0')
  if (days > 0) return `${days}d ${hours}h ${pad(minutes)}m`
  if (hours > 0) return `${hours}h ${pad(minutes)}m ${pad(seconds)}s`
  return `${minutes}m ${pad(seconds)}s`
}

// Watch one auction live. Calls onMessage for every message from the server
// and reconnects by itself if the connection drops.
export function useAuctionLive(auctionId, onMessage) {
  const [connected, setConnected] = useState(false)

  useEffect(() => {
    let socket
    let retryTimer
    let stopped = false

    function connect() {
      const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws'
      socket = new WebSocket(`${protocol}://${window.location.host}/api/auctions/${auctionId}/live`)
      socket.onopen = () => setConnected(true)
      socket.onmessage = (event) => onMessage(JSON.parse(event.data))
      socket.onclose = (event) => {
        setConnected(false)
        // 4404 = auction does not exist: no point retrying.
        if (!stopped && event.code !== 4404) retryTimer = setTimeout(connect, 2000)
      }
    }

    connect()
    return () => {
      stopped = true
      clearTimeout(retryTimer)
      socket.close()
    }
  }, [auctionId, onMessage])

  return connected
}
