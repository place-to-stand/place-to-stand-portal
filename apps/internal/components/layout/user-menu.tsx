'use client'

import { useState, useTransition } from 'react'
import {
  CircleUserRound,
  Keyboard,
  LifeBuoy,
  Loader2,
  LogOut,
  Megaphone,
  Moon,
  Sun,
  MessageSquarePlus,
} from 'lucide-react'

import { Avatar, AvatarFallback, AvatarImage } from '@placetostand/ui/avatar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@placetostand/ui/dropdown-menu'

import { cn } from '@/lib/utils'
import type { AppUser } from '@/lib/auth/session'
import { signOut } from '@/app/(dashboard)/_actions/sign-out'
import { useSidebar } from '@/components/ui/sidebar'
import { useTheme } from '@/components/providers/theme-provider'
import { useKeyboardShortcuts } from '@/components/keyboard/keyboard-shortcuts-dialog'
import { useGetHelp } from '@/components/help/get-help-dialog'
import { useSendFeedback } from '@/components/help/send-feedback'
import { useWhatsNew, WhatsNewDot } from '@/components/help/whats-new-dialog'
import { ShortcutKeys } from '@/components/keyboard/shortcut-keys'
import { SHORTCUTS } from '@/lib/keyboard/shortcuts'
import { openAccountSheet } from '@/lib/account/use-account-sheet'

// Account is your own settings, not a record: a plain icon, no entity colour.
const UserIcon = CircleUserRound

type Props = {
  user: AppUser
  /** 'start' is the menu's own default; 'end' (the default here) hangs it left. */
  align?: 'start' | 'center' | 'end'
  /** Sidebar-footer mode: collapses to a square avatar trigger in icon mode. */
  inSidebar?: boolean
}

export function UserMenu({ user, align = 'end', inSidebar = false }: Props) {
  const [isPending, startTransition] = useTransition()
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const { theme, toggleTheme } = useTheme()
  const { setOpenMobile } = useSidebar()
  const { setOpen: setShortcutsOpen } = useKeyboardShortcuts()
  const { setOpen: setGetHelpOpen } = useGetHelp()
  const whatsNew = useWhatsNew()
  const sendFeedback = useSendFeedback()

  const initials = user.full_name
    ? user.full_name
        .split(' ')
        .map(segment => segment[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : user.email.slice(0, 2).toUpperCase()
  const avatarSrc = user.avatar_url
    ? `/api/storage/user-avatar/${user.id}?v=${encodeURIComponent(user.updated_at ?? '')}`
    : null

  return (
    <>
      <DropdownMenu open={isMenuOpen} onOpenChange={setIsMenuOpen}>
        <DropdownMenuTrigger
          className={cn(
            'hover:bg-muted focus-visible:border-ring focus-visible:ring-ring/50 flex w-full items-center gap-2 rounded-md border px-2 py-1.5 text-sm font-medium transition outline-none focus-visible:ring-[3px]',
            inSidebar &&
              'group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:border-0 group-data-[collapsible=icon]:px-0'
          )}
        >
          <span className='relative shrink-0'>
            <Avatar size='sm'>
              {avatarSrc ? (
                <AvatarImage
                  src={avatarSrc}
                  alt={user.full_name ?? user.email}
                />
              ) : null}
              <AvatarFallback>{initials}</AvatarFallback>
            </Avatar>
            {whatsNew.hasUnseen ? (
              <WhatsNewDot className='ring-background absolute -top-0.5 -right-0.5 ring-2' />
            ) : null}
          </span>
          <div
            className={cn(
              'flex min-w-0 flex-1 flex-col text-left leading-tight',
              inSidebar && 'group-data-[collapsible=icon]:hidden'
            )}
          >
            <span className='truncate text-sm font-medium'>
              {user.full_name ?? user.email}
            </span>
            <span className='text-muted-foreground truncate text-xs capitalize'>
              {user.role.toLowerCase()}
            </span>
          </div>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          className='w-56'
          align={align === 'start' ? undefined : align}
          forceMount
        >
          <DropdownMenuLabel>
            <div className='flex flex-col'>
              <span className='text-sm font-semibold'>
                {user.full_name ?? user.email}
              </span>
              <span className='text-muted-foreground text-xs'>
                {user.email}
              </span>
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuItem
              onSelect={event => {
                event.preventDefault()
                setIsMenuOpen(false)
                openAccountSheet()
              }}
              className='flex items-center gap-2'
            >
              <UserIcon className='h-4 w-4' />
              <span>Account</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={event => {
                event.preventDefault()
                toggleTheme()
              }}
              className='flex items-center gap-2'
            >
              {theme === 'dark' ? (
                <Sun className='h-4 w-4' />
              ) : (
                <Moon className='h-4 w-4' />
              )}
              <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuItem
              onSelect={event => {
                event.preventDefault()
                setIsMenuOpen(false)
                setGetHelpOpen(true)
              }}
              className='flex items-center gap-2'
            >
              <LifeBuoy className='h-4 w-4' />
              <span>Get help</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={event => {
                event.preventDefault()
                setIsMenuOpen(false)
                whatsNew.open()
              }}
              className='flex items-center gap-2'
            >
              <Megaphone className='h-4 w-4' />
              <span>What&rsquo;s new</span>
              {whatsNew.hasUnseen ? <WhatsNewDot className='ml-auto' /> : null}
            </DropdownMenuItem>
            {sendFeedback.available ? (
              <DropdownMenuItem
                onSelect={event => {
                  event.preventDefault()
                  setIsMenuOpen(false)
                  // On a phone the sidebar covers the page: out of the picture.
                  setOpenMobile(false)
                  sendFeedback.open()
                }}
                className='flex items-center gap-2'
              >
                <MessageSquarePlus className='h-4 w-4' />
                <span>Send feedback</span>
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem
              onSelect={event => {
                event.preventDefault()
                setIsMenuOpen(false)
                setShortcutsOpen(true)
              }}
              className='flex items-center gap-2'
            >
              <Keyboard className='h-4 w-4' />
              <span>Keyboard shortcuts</span>
              <ShortcutKeys
                shortcut={SHORTCUTS.showShortcuts}
                size='sm'
                className='ml-auto'
              />
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuItem
              disabled={isPending}
              onSelect={event => {
                event.preventDefault()
                setIsMenuOpen(false)
                startTransition(async () => {
                  await signOut()
                })
              }}
              className='flex items-center gap-2'
            >
              {isPending ? (
                <Loader2 className='h-4 w-4 animate-spin' />
              ) : (
                <LogOut className='h-4 w-4' />
              )}
              <span>Sign out</span>
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  )
}
