import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

export const ConfirmButton = ({ title, description, onConfirm, children, testId, variant = "ghost", size = "sm", confirmLabel = "Delete" }) => (
  <AlertDialog>
    <AlertDialogTrigger asChild>
      <Button variant={variant} size={size} className="h-8 rounded-full text-slate-500 hover:text-rose-600" data-testid={testId}>{children}</Button>
    </AlertDialogTrigger>
    <AlertDialogContent className="bg-white">
      <AlertDialogHeader>
        <AlertDialogTitle>{title}</AlertDialogTitle>
        <AlertDialogDescription>{description}</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel data-testid="confirm-cancel-btn">Cancel</AlertDialogCancel>
        <AlertDialogAction className="bg-rose-600 hover:bg-rose-700" onClick={onConfirm} data-testid="confirm-action-btn">{confirmLabel}</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
);
