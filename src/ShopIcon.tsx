const paths: Record<string,string> = {
 send: 'm21 3-7 18-4-8-8-4 19-6ZM10 13 21 3',
 refresh: 'M20 7v5h-5M20 12a8 8 0 1 0-2.34 5.66',
 chat:'M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l1.7-4A8.5 8.5 0 1 1 21 11.5Z', box:'m3 7 9-4 9 4v10l-9 4-9-4V7Zm0 0 9 4 9-4m-9 4v10', user:'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z', photo:'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M16 9h.01', left:'m12 5-7 7 7 7M5 12h15', info:'M12 11v6m0-10h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z',
}
export default function ShopIcon({name}: {name:string}) {
 return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>
}
