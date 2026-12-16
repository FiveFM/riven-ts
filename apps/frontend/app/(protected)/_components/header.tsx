"use client";

import { Menu, Search } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import {
  useDebounce,
  useEvent,
  useLifecycles,
  useMedia,
  useUnmount,
} from "react-use";

import { Button } from "#components/_ui/button.tsx";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "#components/_ui/input-group.tsx";
import { Kbd } from "#components/_ui/kbd.tsx";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "#components/_ui/sheet.tsx";
import { ThemeSwitcher } from "#components/theme-switcher/theme-switcher.tsx";

import { LogOutButton } from "./sidebar/_components/log-out-button.tsx";

import type { SidebarItem } from "./sidebar/sidebar.tsx";
import type { RedirectType } from "next/dist/client/components/redirect-error";

interface HeaderProps {
  sidebarItems: readonly SidebarItem[];
  signedIn: boolean;
  modifierKey: "⌘" | "⌃";
}

/**
 * Top bar with the global search input (focused with ⌘/Ctrl+K) that navigates
 * to the explore page, plus navigation on small screens.
 */
export function Header({ modifierKey, sidebarItems, signedIn }: HeaderProps) {
  const menuTitle = useRef<HTMLHeadingElement>(null);
  const isDesktop = useMedia("(min-width: 48rem)", false);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();

  // Local input value state to decouple from URL updates whilst typing
  const inputRef = useRef<HTMLInputElement | null>(null);

  const urlQuery = searchParams.get("query") ?? "";
  // The URL may still reflect an older query during a slow navigation.
  const requestedQuery = useRef(urlQuery);

  const form = useForm({
    defaultValues: { query: urlQuery },
  });

  const inputValue = useWatch({
    control: form.control,
    name: "query",
  });

  function onKeyDown(event: KeyboardEvent) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();

      inputRef.current?.focus();
    }
  }

  useLifecycles(
    () => {
      document.addEventListener("keydown", onKeyDown);
    },
    () => {
      document.removeEventListener("keydown", onKeyDown);
    },
  );

  function navigateToSearch(query: string) {
    requestedQuery.current = query;

    const isExplorePage = pathname === "/explore";
    const navigationType: RedirectType = isExplorePage ? "replace" : "push";
    const navigationUrl =
      `/explore?query=${encodeURIComponent(query)}` as const;

    router[navigationType](navigationUrl);
  }

  const onSubmit = form.handleSubmit(({ query }) => {
    navigateToSearch(query);
  });

  const [, cancelNavigateToSearch] = useDebounce(
    () => {
      if (inputValue !== requestedQuery.current) {
        void onSubmit();
      }
    },
    200,
    [inputValue],
  );

  useEffect(() => {
    requestedQuery.current = urlQuery;

    // Leaving search should discard pending edits, even if the input still has focus.
    if (pathname !== "/explore") {
      cancelNavigateToSearch();
    } else if (inputRef.current === document.activeElement) {
      return;
    }

    if (urlQuery !== form.getValues("query")) {
      form.reset({ query: urlQuery });
    }
  }, [pathname, urlQuery, form, cancelNavigateToSearch]);

  useEvent(
    "riven:search",
    ({ detail: { query } }: CustomEvent<{ query: string }>) => {
      if (query) {
        cancelNavigateToSearch();
        form.setValue("query", query);

        inputRef.current?.focus();

        navigateToSearch(query);
      }
    },
  );

  useUnmount(cancelNavigateToSearch);

  return (
    <header
      className="
        pointer-events-none absolute top-0 left-0 z-50 h-20 w-full items-center
        bg-linear-to-b from-black/50 to-transparent px-4 transition-all
        duration-500
        md:flex md:px-16
      "
    >
      <div
        className="
          pointer-events-auto flex w-full items-center justify-between gap-4
          md:pr-6
        "
      >
        <form
          className="
            mx-auto w-full max-w-lg transition-all duration-300
            focus-within:max-w-xl
          "
          onSubmit={(event) => {
            cancelNavigateToSearch();

            void onSubmit(event);
          }}
        >
          <InputGroup
            className="
              h-11 w-full rounded-full border border-white/5 bg-white/5
              shadow-lg backdrop-blur-xl transition-all duration-300
              focus-within:border-white/10 focus-within:bg-black/40
              focus-within:ring-1 focus-within:ring-white/20
              hover:bg-white/10
            "
          >
            <InputGroupAddon align="inline-start" className="pl-4">
              <Search className="size-4 text-white/50" />
            </InputGroupAddon>
            <Controller
              name="query"
              control={form.control}
              render={({ field }) => (
                <InputGroupInput
                  {...field}
                  ref={(el) => {
                    field.ref(el);

                    inputRef.current = el;
                  }}
                  placeholder="Search movies, shows, people..."
                  aria-label="Search"
                  enterKeyHint="search"
                  className="
                    font-medium
                    placeholder:text-white/40
                  "
                  autoComplete="off"
                />
              )}
            />
            <InputGroupAddon
              align="inline-end"
              className="
                hidden pr-4
                md:flex
              "
            >
              <Kbd
                className="
                  h-5 min-h-0 border-white/10 bg-white/5 px-1.5 text-[10px]
                  text-white/50
                "
              >
                {modifierKey} K
              </Kbd>
            </InputGroupAddon>
          </InputGroup>
        </form>

        {!isDesktop && (
          <Sheet>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                aria-label="Open navigation"
                className="
                  size-10 shrink-0 rounded-xl bg-background/60 backdrop-blur-md
                  md:hidden
                "
              >
                <Menu className="size-5" />
              </Button>
            </SheetTrigger>
            <SheetContent
              aria-describedby={undefined}
              onOpenAutoFocus={(event) => {
                // Radix skips links and would focus the theme switcher, opening its tooltip.
                event.preventDefault();

                menuTitle.current?.focus();
              }}
              className="overflow-y-auto"
            >
              <SheetHeader>
                <SheetTitle ref={menuTitle} tabIndex={-1}>
                  Navigation
                </SheetTitle>
              </SheetHeader>
              <nav
                className="flex flex-col gap-1 px-3"
                aria-label="Main Navigation"
              >
                {sidebarItems
                  .filter((item) => !item.hidden)
                  .map((item) => (
                    <SheetClose key={item.href} asChild>
                      <Link
                        href={item.href}
                        aria-current={
                          pathname === item.href ? "page" : undefined
                        }
                        className="
                          flex min-h-11 items-center gap-3 rounded-md px-3
                          hover:bg-accent/80
                          aria-[current=page]:bg-accent
                          [&_svg]:size-5
                        "
                      >
                        {item.icon}
                        {item.label}
                      </Link>
                    </SheetClose>
                  ))}
              </nav>
              <SheetFooter className="flex-row items-center justify-between">
                <ThemeSwitcher />
                {signedIn ? (
                  <LogOutButton />
                ) : (
                  <SheetClose asChild>
                    <Link href="/login">Login</Link>
                  </SheetClose>
                )}
              </SheetFooter>
            </SheetContent>
          </Sheet>
        )}
      </div>
    </header>
  );
}
