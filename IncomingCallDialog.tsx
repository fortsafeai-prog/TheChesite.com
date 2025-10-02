import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Phone, PhoneOff, Video } from 'lucide-react';

interface IncomingCallDialogProps {
  open: boolean;
  callerName: string;
  callType: 'audio' | 'video';
  onAccept: () => void;
  onReject: () => void;
}

const IncomingCallDialog = ({
  open,
  callerName,
  callType,
  onAccept,
  onReject,
}: IncomingCallDialogProps) => {
  return (
    <AlertDialog open={open}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <div className="flex justify-center mb-4">
            {callType === 'video' ? (
              <div className="w-20 h-20 rounded-full bg-primary/20 flex items-center justify-center">
                <Video className="w-10 h-10 text-primary" />
              </div>
            ) : (
              <div className="w-20 h-20 rounded-full bg-primary/20 flex items-center justify-center">
                <Phone className="w-10 h-10 text-primary" />
              </div>
            )}
          </div>
          <AlertDialogTitle className="text-center text-2xl">
            Incoming {callType === 'video' ? 'Video' : 'Audio'} Call
          </AlertDialogTitle>
          <AlertDialogDescription className="text-center text-lg">
            {callerName} is calling you...
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="flex-row justify-center gap-4 sm:justify-center">
          <AlertDialogCancel
            onClick={onReject}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90 w-14 h-14 rounded-full p-0"
          >
            <PhoneOff className="w-6 h-6" />
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={onAccept}
            className="bg-green-500 hover:bg-green-600 w-14 h-14 rounded-full p-0"
          >
            <Phone className="w-6 h-6" />
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

export default IncomingCallDialog;
