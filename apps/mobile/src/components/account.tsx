import { useState } from 'react';
import { Share, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { api, useAct } from '../lib/app';
import { navigator } from '../lib/nav';
import { C } from '../theme';
import { Heading, T } from './text';
import { Button, Confirm, Sheet } from './ui';

/** Taking your data, signing out and leaving. Also open to a suspended person. */
export function YourData() {
  const { act, say } = useAct(), [copy, setCopy] = useState(''), [deleting, setDeleting] = useState(false);
  return (
    <View style={{ gap: 10 }}>
      <Heading size={22}>Your data and account</Heading>
      <Button look="quiet" label="Get a copy of my data" onPress={async () => { const t = await act(() => api.exportData()); if (t) setCopy(t); }} />
      <Button look="quiet" label="Sign out" onPress={() => act(() => api.signOut(), 'You’re signed out.')} />
      <Button look="bare" color={C.danger} label="Delete my account" onPress={() => setDeleting(true)} />
      {!!copy && <Sheet title="Your data" onClose={() => setCopy('')}><T size={13} selectable numberOfLines={14}>{copy}</T><Button wide label="Copy all" onPress={async () => { await Clipboard.setStringAsync(copy); say('Copied.'); }} /><Button wide look="quiet" label="Send it somewhere" onPress={() => { Share.share({ message: copy }).catch(() => {}); }} /></Sheet>}
      {deleting && <Confirm title="Delete your account?" action="Delete everything" onClose={() => setDeleting(false)} onYes={() => { setDeleting(false); act(async () => { await api.deleteAccount(); if (navigator.isReady()) navigator.navigate('Start', undefined, { pop: true }); }, 'Your account and everything in it is gone.'); }}>Your works, collections, comments and connections will be removed, including from other people’s collections. This can’t be undone.</Confirm>}
    </View>
  );
}
