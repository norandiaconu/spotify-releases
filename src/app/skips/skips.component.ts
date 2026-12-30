import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, inject, signal } from '@angular/core';

@Component({
    selector: 'app-skips',
    imports: [],
    templateUrl: './skips.component.html',
    styleUrl: './skips.component.scss'
})
export class SkipsComponent {
    readonly dialogRef = inject(DialogRef<string[]>);
    readonly data = inject<{ skips: string[] }>(DIALOG_DATA);

    protected skips = signal<string[]>([]);
    protected dataChanged = false;
    protected alreadyAdded = false;

    constructor() {
        this.skips.set(this.data.skips);
    }

    protected add(name: string): void {
        if (this.skips()) {
            if (this.skips().includes(name)) {
                this.alreadyAdded = true;
            } else {
                this.skips.update((skips) => [...skips, name]);
                this.alreadyAdded = false;
                this.dataChanged = true;
            }
        } else {
            this.skips.set([name]);
            this.alreadyAdded = false;
            this.dataChanged = true;
        }
    }

    protected save(): void {
        if (this.dataChanged) {
            this.dialogRef.close(this.skips());
        }
    }

    protected remove(name: string): void {
        this.skips.update((current) => current.filter((item) => item !== name));
        this.dataChanged = true;
    }
}
