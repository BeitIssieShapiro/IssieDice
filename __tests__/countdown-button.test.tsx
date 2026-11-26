/**
 * The settings / unlock buttons need a press-and-hold (a "parent lock"), so a
 * child tapping the screen cannot open settings.
 */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { CountdownButton } from '../src/settings-btn';

const g = global as any;
let wasDev: boolean;

beforeEach(() => {
    wasDev = g.__DEV__;
    g.__DEV__ = false; // in __DEV__ builds the countdown is skipped
    jest.useFakeTimers();
    jest.spyOn(console, 'log').mockImplementation(() => { });
});
afterEach(() => {
    g.__DEV__ = wasDev;
    jest.useRealTimers();
});

const renderButton = (onComplete = jest.fn()) => {
    render(<CountdownButton onComplete={onComplete} style={{}} icon="setting" textKey="UnlockIn" textLocation="left" delayInSeconds={3} />);
    return { onComplete, button: screen.root };
};

test('holding for the full delay fires onComplete once and counts down on screen', () => {
    const { onComplete, button } = renderButton();
    expect(screen.queryByText(/Unlock in/)).toBeNull();

    fireEvent(button, 'pressIn');
    expect(screen.getByText('Unlock in 3 seconds')).toBeTruthy();
    act(() => { jest.advanceTimersByTime(1000); });
    expect(screen.getByText('Unlock in 2 seconds')).toBeTruthy();
    // one tick per second: each second is scheduled after the previous render
    act(() => { jest.advanceTimersByTime(1000); });
    act(() => { jest.advanceTimersByTime(1000); });

    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/Unlock in/)).toBeNull();
});

test('releasing early cancels', () => {
    const { onComplete, button } = renderButton();
    fireEvent(button, 'pressIn');
    act(() => { jest.advanceTimersByTime(2500); });
    fireEvent(button, 'pressOut');
    act(() => { jest.advanceTimersByTime(5000); });

    expect(onComplete).not.toHaveBeenCalled();
    expect(screen.queryByText(/Unlock in/)).toBeNull();
});

test('in development builds a press opens immediately', () => {
    g.__DEV__ = true;
    const { onComplete, button } = renderButton();
    fireEvent(button, 'pressIn');
    expect(onComplete).toHaveBeenCalledTimes(1);
});
