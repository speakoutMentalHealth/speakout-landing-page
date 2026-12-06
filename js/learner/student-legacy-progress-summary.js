// This legacy collection is not the authoritative current learning or reading ledger.
export function summarizeLegacyProgress(rows){
 const books=rows.filter(r=>r?.type==="book"),courses=rows.filter(r=>r?.type==="course");
 return {books,courses,booksOpened:books.filter(r=>["opened","downloaded"].includes(r.status)).length,booksDownloaded:books.filter(r=>r.status==="downloaded").length,coursesStarted:courses.filter(r=>["started","completed"].includes(r.status)).length,coursesCompleted:courses.filter(r=>r.status==="completed").length};
}
