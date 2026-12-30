import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SkipsComponent } from './skips.component';
import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';

describe('Skips', () => {
    let component: SkipsComponent;
    let fixture: ComponentFixture<SkipsComponent>;

    const mockDialogRef = {
        close: vi.fn()
    };

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [SkipsComponent],
            providers: [
                { provide: DialogRef, useValue: mockDialogRef },
                { provide: DIALOG_DATA, useValue: { skips: ['Test'] } }
            ]
        }).compileComponents();

        fixture = TestBed.createComponent(SkipsComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
