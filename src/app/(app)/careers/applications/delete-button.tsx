"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { deleteCareerApplication } from "./actions";

export function DeleteApplicationButton({ id }: { id: string }) {
  const [confirming, setConfirming] = useState(false);
  return <form action={deleteCareerApplication} className="flex items-center gap-2">
    <input type="hidden" name="id" value={id}/>
    {confirming ? <><span className="text-xs text-red-200">Delete permanently?</span><Button type="submit" size="sm" variant="destructive">Confirm</Button><Button type="button" size="sm" variant="ghost" onClick={() => setConfirming(false)}>Cancel</Button></> : <Button type="button" size="sm" variant="ghost" aria-label="Delete application" onClick={() => setConfirming(true)}><Trash2 className="size-4"/>Delete</Button>}
  </form>;
}
